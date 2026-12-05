package com.partynearme.core.api

import com.partynearme.core.ApiException
import com.partynearme.core.AppConfig
import com.partynearme.core.auth.SessionManager
import com.partynearme.core.i18n.I18n
import com.partynearme.core.i18n.t
import com.partynearme.core.model.AccountSettings
import com.partynearme.core.model.Comment
import com.partynearme.core.model.CommentPage
import com.partynearme.core.model.Conversation
import com.partynearme.core.model.ConversationPage
import com.partynearme.core.model.Event
import com.partynearme.core.model.EventList
import com.partynearme.core.model.EventPage
import com.partynearme.core.model.EventUpdate
import com.partynearme.core.model.ForYouPage
import com.partynearme.core.model.CheckInAt
import com.partynearme.core.model.GuestList
import com.partynearme.core.model.Insights
import com.partynearme.core.model.Interaction
import com.partynearme.core.model.Interest
import com.partynearme.core.model.InviteResult
import com.partynearme.core.model.LatLng
import com.partynearme.core.model.ListedPerson
import com.partynearme.core.model.Message
import com.partynearme.core.model.MessagePage
import com.partynearme.core.model.ModerationQueue
import com.partynearme.core.model.NewEvent
import com.partynearme.core.model.NewPost
import com.partynearme.core.model.NotificationPage
import com.partynearme.core.model.OwnProfile
import com.partynearme.core.model.PeoplePage
import com.partynearme.core.model.Post
import com.partynearme.core.model.PostPage
import com.partynearme.core.model.PublicProfile
import com.partynearme.core.model.RelationshipStatus
import com.partynearme.core.model.FeedbackItem
import com.partynearme.core.model.FeedbackItemPage
import com.partynearme.core.model.MyFeedback
import com.partynearme.core.model.MyFeedbackPage
import com.partynearme.core.model.ReportedItem
import com.partynearme.core.model.ShareLinkState
import com.partynearme.core.model.UploadId
import com.partynearme.core.model.UploadTicket
import io.ktor.client.HttpClient
import io.ktor.client.request.HttpRequestBuilder
import io.ktor.client.request.bearerAuth
import io.ktor.client.request.header
import io.ktor.client.request.parameter
import io.ktor.client.request.put
import io.ktor.client.request.request
import io.ktor.client.request.setBody
import io.ktor.client.statement.HttpResponse
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpMethod
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import io.ktor.http.encodeURLPathPart
import io.ktor.http.isSuccess
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonPrimitive

/** The PartyNearMe API. Every call is signed in; a 401 triggers one token refresh and a retry. */
class ApiClient(
    private val http: HttpClient,
    private val config: AppConfig,
    private val sessions: SessionManager,
    /**
     * Hears every call's outcome (status 0 when the network failed), with the
     * path as called; analytics turns these into actions and struggles.
     */
    private val onResult: suspend (method: String, path: String, status: Int) -> Unit = { _, _, _ -> },
) {
    // Feed

    /** [cursor] comes from the previous page; a [FeedExpiredException] means start again from the top. */
    suspend fun feed(lat: Double?, lng: Double?, cursor: String? = null, limit: Int = 20): PostPage =
        call(HttpMethod.Get, "/feed", expect = { if (it == HttpStatusCode.Gone) throw FeedExpiredException() }) {
            parameter("lat", lat); parameter("lng", lng); parameter("cursor", cursor); parameter("limit", limit)
        }

    suspend fun logInteractions(events: List<Interaction>) {
        if (events.isEmpty()) return
        events.chunked(50).forEach { batch -> callUnit(HttpMethod.Post, "/interactions") { json(InteractionBatch(batch)) } }
    }

    // Posts

    suspend fun requestUpload(contentType: String, sizeBytes: Long): UploadTicket =
        call(HttpMethod.Post, "/uploads") { json(UploadRequest(contentType, sizeBytes)) }

    /** Sends the photo straight to storage with the signed URL; the API never sees the bytes. */
    suspend fun upload(ticket: UploadTicket, bytes: ByteArray) {
        val response = reporting("PUT", "/photo-upload") {
            http.put(ticket.uploadUrl) {
                ticket.headers.forEach { (name, value) -> header(name, value) }
                setBody(bytes)
            }
        }
        if (!response.status.isSuccess()) onResult("PUT", "/photo-upload", response.status.value)
        if (!response.status.isSuccess()) throw ApiException(response.status.value, t("The photo didn't upload. Try again."))
    }

    /** Uploads one photo and returns its upload id. */
    suspend fun uploadPhoto(contentType: String, bytes: ByteArray): String {
        val ticket = requestUpload(contentType, bytes.size.toLong())
        upload(ticket, bytes)
        return ticket.uploadId
    }

    suspend fun createPost(post: NewPost): Post = call(HttpMethod.Post, "/posts") { json(post) }
    suspend fun post(id: String): Post = call(HttpMethod.Get, "/posts/${id.path()}")
    suspend fun deletePost(id: String) = callUnit(HttpMethod.Delete, "/posts/${id.path()}")
    /** An empty [caption] removes it. The server checks the new words, so a post can be hidden afterwards. */
    suspend fun updateCaption(id: String, caption: String): Post =
        call(HttpMethod.Patch, "/posts/${id.path()}") { json(CaptionBody(caption)) }
    /** Sets everyone tagged on your post; people left out are untagged. */
    suspend fun setTags(id: String, userIds: List<String>): Post =
        call(HttpMethod.Put, "/posts/${id.path()}/tags") { json(TagBody(userIds)) }
    /** Takes you off someone else's post. */
    suspend fun untagMe(id: String) = callUnit(HttpMethod.Delete, "/posts/${id.path()}/tags/me")
    suspend fun like(id: String) = callUnit(HttpMethod.Put, "/posts/${id.path()}/like")
    suspend fun unlike(id: String) = callUnit(HttpMethod.Delete, "/posts/${id.path()}/like")
    suspend fun savePost(id: String, saved: Boolean) =
        callUnit(if (saved) HttpMethod.Put else HttpMethod.Delete, "/posts/${id.path()}/save")
    /** Saved posts, most recently saved first. */
    suspend fun savedPosts(cursor: String? = null): PostPage =
        call(HttpMethod.Get, "/me/saved/posts") { parameter("cursor", cursor) }

    /** Newest first. */
    suspend fun comments(postId: String, cursor: String? = null): CommentPage =
        call(HttpMethod.Get, "/posts/${postId.path()}/comments") { parameter("cursor", cursor) }
    suspend fun addComment(postId: String, body: String): Comment =
        call(HttpMethod.Post, "/posts/${postId.path()}/comments") { json(SendBody(body)) }
    suspend fun deleteComment(id: String) = callUnit(HttpMethod.Delete, "/comments/${id.path()}")

    suspend fun userPosts(userId: String, cursor: String? = null): PostPage =
        call(HttpMethod.Get, "/users/${userId.path()}/posts") { parameter("cursor", cursor) }

    // Events

    /** [from] and [to] are ISO-8601 times (default: now to two weeks ahead); [interestId] picks one kind of party. */
    suspend fun nearbyEvents(
        lat: Double,
        lng: Double,
        radiusKm: Double = 10.0,
        cursor: String? = null,
        from: String? = null,
        to: String? = null,
        interestId: Int? = null,
    ): EventPage =
        call(HttpMethod.Get, "/events/nearby") {
            parameter("lat", lat); parameter("lng", lng); parameter("radius_km", radiusKm); parameter("cursor", cursor)
            parameter("from", from); parameter("to", to); parameter("interest_id", interestId)
        }

    /** Parties around the user ranked by what they like, with a reason for each. */
    suspend fun forYouEvents(
        lat: Double,
        lng: Double,
        radiusKm: Double = 25.0,
        from: String? = null,
        to: String? = null,
        interestId: Int? = null,
    ): ForYouPage =
        call(HttpMethod.Get, "/events/for-you") {
            parameter("lat", lat); parameter("lng", lng); parameter("radius_km", radiusKm)
            parameter("from", from); parameter("to", to); parameter("interest_id", interestId)
        }

    suspend fun myEvents(organising: Boolean): List<Event> =
        call(HttpMethod.Get, "/me/events") { parameter("role", if (organising) "organising" else "going") }

    suspend fun event(id: String): Event = call(HttpMethod.Get, "/events/${id.path()}")
    /** Photos posted at a party, newest first. */
    suspend fun eventPosts(id: String, cursor: String? = null): PostPage =
        call(HttpMethod.Get, "/events/${id.path()}/posts") { parameter("cursor", cursor) }
    suspend fun createEvent(event: NewEvent): Event = call(HttpMethod.Post, "/events") { json(event) }
    /** Organiser only. Cancelling tells guests with a push. */
    suspend fun updateEvent(id: String, update: EventUpdate): Event =
        call(HttpMethod.Patch, "/events/${id.path()}") { json(update) }
    /** Takes the party's kind off. Sent on its own so the null reaches the server. */
    suspend fun clearEventKind(id: String): Event =
        call(HttpMethod.Patch, "/events/${id.path()}") {
            contentType(ContentType.Application.Json)
            setBody("""{"interest_id":null}""")
        }
    /** How the party did, for its host. */
    suspend fun insights(id: String): Insights = call(HttpMethod.Get, "/events/${id.path()}/insights")
    /** "I'm here": only near the venue while the party is on. */
    suspend fun checkIn(id: String, at: LatLng): Event =
        call(HttpMethod.Put, "/events/${id.path()}/check-in") { json(CheckInAt(at.lat, at.lng, at.accuracyM)) }
    /** The host ticks a guest off at the door, or takes the tick back. */
    suspend fun setGuestCheckIn(id: String, userId: String, arrived: Boolean) =
        callUnit(if (arrived) HttpMethod.Put else HttpMethod.Delete, "/events/${id.path()}/guests/${userId.path()}/check-in")
    /** Who asked to come and who's going, for the host. */
    suspend fun guests(id: String): GuestList = call(HttpMethod.Get, "/events/${id.path()}/guests")
    suspend fun approveGuest(id: String, userId: String) =
        callUnit(HttpMethod.Post, "/events/${id.path()}/guests/${userId.path()}/approve")
    /** Declines a request, or takes someone off the guest list. */
    suspend fun removeGuest(id: String, userId: String) =
        callUnit(HttpMethod.Delete, "/events/${id.path()}/guests/${userId.path()}")
    /** Host only: a new share link (the old one and its QR code stop working at once). */
    suspend fun renewShareLink(id: String): String? =
        call<ShareLinkState>(HttpMethod.Post, "/events/${id.path()}/share-link").shareToken
    /** Host only: turns the party's share link off. */
    suspend fun turnOffShareLink(id: String): String? =
        call<ShareLinkState>(HttpMethod.Delete, "/events/${id.path()}/share-link").shareToken
    suspend fun deleteEvent(id: String) = callUnit(HttpMethod.Delete, "/events/${id.path()}")
    suspend fun saveEvent(id: String, saved: Boolean) =
        callUnit(if (saved) HttpMethod.Put else HttpMethod.Delete, "/events/${id.path()}/save")
    /** Saved parties, most recently saved first. */
    suspend fun savedEvents(): List<Event> = call<EventList>(HttpMethod.Get, "/me/saved/events").events

    /** [status] is "going" or "interested"; null removes the RSVP. */
    /** The cover shows once the server has checked the photo. */
    suspend fun setCover(eventId: String, uploadId: String) =
        callUnit(HttpMethod.Put, "/events/${eventId.path()}/cover") { json(UploadId(uploadId)) }
    suspend fun removeCover(eventId: String) = callUnit(HttpMethod.Delete, "/events/${eventId.path()}/cover")

    suspend fun rsvp(eventId: String, status: String?): Event =
        if (status == null) {
            callUnit(HttpMethod.Delete, "/events/${eventId.path()}/rsvp")
            event(eventId)
        } else {
            call(HttpMethod.Put, "/events/${eventId.path()}/rsvp") { json(RsvpBody(status)) }
        }

    // People

    suspend fun me(): OwnProfile = call(HttpMethod.Get, "/me")
    suspend fun updateMe(username: String? = null, displayName: String? = null, bio: String? = null): OwnProfile =
        call(HttpMethod.Patch, "/me") { json(ProfileUpdate(username, displayName, bio)) }
    /** Null hides the heart. Sent on its own so the null reaches the server. */
    suspend fun setRelationshipStatus(status: RelationshipStatus?): OwnProfile =
        call(HttpMethod.Patch, "/me") {
            contentType(ContentType.Application.Json)
            setBody(if (status == null) """{"relationship_status":null}""" else """{"relationship_status":"${status.wire}"}""")
        }
    /** The picture shows once the server has checked the photo. */
    suspend fun setAvatar(uploadId: String) = callUnit(HttpMethod.Put, "/me/avatar") { json(UploadId(uploadId)) }
    suspend fun removeAvatar() = callUnit(HttpMethod.Delete, "/me/avatar")
    suspend fun interests(): List<Interest> = call(HttpMethod.Get, "/interests")
    suspend fun setInterests(ids: List<Int>): OwnProfile = call(HttpMethod.Put, "/me/interests") { json(InterestIds(ids)) }
    suspend fun user(id: String): PublicProfile = call(HttpMethod.Get, "/users/${id.path()}")
    suspend fun follow(id: String) = callUnit(HttpMethod.Put, "/users/${id.path()}/follow")
    suspend fun unfollow(id: String) = callUnit(HttpMethod.Delete, "/users/${id.path()}/follow")
    suspend fun block(id: String) = callUnit(HttpMethod.Put, "/users/${id.path()}/block")
    suspend fun unblock(id: String) = callUnit(HttpMethod.Delete, "/users/${id.path()}/block")
    suspend fun searchUsers(query: String): List<ListedPerson> =
        call<PeoplePage>(HttpMethod.Get, "/users/search") { parameter("q", query) }.users
    suspend fun followers(id: String, cursor: String? = null): PeoplePage =
        call(HttpMethod.Get, "/users/${id.path()}/followers") { parameter("cursor", cursor) }
    suspend fun following(id: String, cursor: String? = null): PeoplePage =
        call(HttpMethod.Get, "/users/${id.path()}/following") { parameter("cursor", cursor) }
    suspend fun blockedUsers(): List<ListedPerson> = call<PeoplePage>(HttpMethod.Get, "/me/blocks").users

    suspend fun settings(): AccountSettings = call(HttpMethod.Get, "/me/settings")
    suspend fun updateSettings(settings: AccountSettings): AccountSettings =
        call(HttpMethod.Patch, "/me/settings") { json(settings) }

    // Safety

    suspend fun report(targetType: ReportTarget, targetId: String, reason: String) =
        callUnit(HttpMethod.Post, "/reports") { json(ReportBody(targetType.wire, targetId, reason)) }

    /** Open reports, one entry per reported thing. Moderators only. */
    suspend fun moderationQueue(): List<ReportedItem> = call<ModerationQueue>(HttpMethod.Get, "/moderation/queue").items

    /** Acts on a reported thing and closes its reports. Moderators only. */
    suspend fun moderate(targetType: String, targetId: String, action: ModerationAction, note: String? = null) =
        callUnit(HttpMethod.Post, "/moderation/actions") { json(ModerationBody(targetType, targetId, action.wire, note)) }

    /** Send feedback messages, newest first, optionally one status only. Moderators only. */
    suspend fun moderationFeedback(status: String? = null, before: String? = null): List<FeedbackItem> =
        call<FeedbackItemPage>(HttpMethod.Get, "/moderation/feedback") { parameter("status", status); parameter("before", before) }.items

    /**
     * Changes what the sender sees about their message: any of status, helpful,
     * note (JsonNull clears it) and give_founding. Shipped tells them once. Moderators only.
     */
    suspend fun updateFeedback(feedbackId: String, fields: JsonObject) =
        callUnit(HttpMethod.Patch, "/moderation/feedback/${feedbackId.path()}") { json(fields) }

    /** Gives or takes away the founding member badge. Moderators only. */
    suspend fun setFounding(userId: String, on: Boolean) =
        callUnit(if (on) HttpMethod.Put else HttpMethod.Delete, "/moderation/users/${userId.path()}/founding")

    /** Deletes the signed-in account and everything it owns. */
    suspend fun deleteAccount() = callUnit(HttpMethod.Delete, "/me")

    // Chat

    suspend fun inbox(cursor: String? = null): ConversationPage =
        call(HttpMethod.Get, "/conversations") { parameter("cursor", cursor) }
    suspend fun startConversation(userId: String): Conversation =
        call(HttpMethod.Post, "/conversations") { json(StartConversation(userId)) }
    suspend fun conversation(id: String): Conversation = call(HttpMethod.Get, "/conversations/${id.path()}")
    suspend fun unreadCount(): Int = call<UnreadCount>(HttpMethod.Get, "/conversations/unread").unreadCount

    /** Newest first; pass the oldest id you have as [before] to page back. */
    suspend fun messages(conversationId: String, before: String? = null): MessagePage =
        call(HttpMethod.Get, "/conversations/${conversationId.path()}/messages") { parameter("before", before) }

    suspend fun send(conversationId: String, body: String): Message =
        call(HttpMethod.Post, "/conversations/${conversationId.path()}/messages") { json(SendBody(body)) }

    /** Sends a party invite to each person as a chat message; returns how many went. */
    suspend fun invite(eventId: String, userIds: List<String>): InviteResult =
        call(HttpMethod.Post, "/events/${eventId.path()}/invites") { json(InviteBody(userIds)) }
    suspend fun markRead(conversationId: String) =
        callUnit(HttpMethod.Post, "/conversations/${conversationId.path()}/read")

    // Notifications

    /** Likes, comments, follows, RSVPs and party reminders, newest first. */
    suspend fun notifications(): NotificationPage = call(HttpMethod.Get, "/notifications")
    suspend fun unreadNotifications(): Int = call<UnreadCount>(HttpMethod.Get, "/notifications/unread").unreadCount
    /** Called when the user opens their notifications, so the bell's count clears. */
    suspend fun markNotificationsSeen() = callUnit(HttpMethod.Post, "/notifications/seen")

    // Push

    suspend fun registerDevice(token: String, platform: String) =
        callUnit(HttpMethod.Put, "/devices/${token.path()}") { json(DeviceBody(platform, I18n.tag)) }
    suspend fun unregisterDevice(token: String) = callUnit(HttpMethod.Delete, "/devices/${token.path()}")

    // Feedback

    suspend fun sendFeedback(
        kind: String, body: String?, score: Int?, screen: String?, platform: String, appVersion: String?,
    ) = callUnit(HttpMethod.Post, "/feedback") {
        json(FeedbackBody(kind, score, body, screen?.take(40), platform, appVersion?.take(20)))
    }

    /** What the user wrote in Send feedback, newest first, and what happened to each. */
    suspend fun myFeedback(): List<MyFeedback> = call<MyFeedbackPage>(HttpMethod.Get, "/feedback/mine").items

    // Plumbing

    private suspend inline fun <reified T> call(
        method: HttpMethod,
        path: String,
        noinline expect: (HttpStatusCode) -> Unit = {},
        noinline configure: HttpRequestBuilder.() -> Unit = {},
    ): T = json.decodeFromString(send(method, path, expect, configure))

    private suspend fun callUnit(method: HttpMethod, path: String, configure: HttpRequestBuilder.() -> Unit = {}) {
        send(method, path, {}, configure)
    }

    private suspend fun send(
        method: HttpMethod,
        path: String,
        expect: (HttpStatusCode) -> Unit,
        configure: HttpRequestBuilder.() -> Unit,
    ): String {
        suspend fun attempt(token: String): HttpResponse = http.request("${config.apiBaseUrl}$path") {
            this.method = method
            bearerAuth(token)
            // Server text (errors) comes back in the language the app shows.
            header(HttpHeaders.AcceptLanguage, I18n.tag)
            configure()
        }
        val token = sessions.accessToken()
        val response = reporting(method.value, path) {
            val first = attempt(token)
            if (first.status == HttpStatusCode.Unauthorized) attempt(sessions.refresh(token)) else first
        }
        onResult(method.value, path, response.status.value)
        expect(response.status)
        val text = response.bodyAsText()
        if (!response.status.isSuccess()) throw ApiException(response.status.value, errorMessage(response.status, text))
        return text
    }

    /** Runs a request, telling [onResult] about one that never got an answer (offline, timed out). */
    private suspend fun reporting(method: String, path: String, request: suspend () -> HttpResponse): HttpResponse =
        try {
            request()
        } catch (e: Exception) {
            if (e !is kotlinx.coroutines.CancellationException) onResult(method, path, 0)
            throw e
        }

    private inline fun <reified B> HttpRequestBuilder.json(body: B) {
        contentType(ContentType.Application.Json)
        setBody(json.encodeToString(body))
    }

    private fun String.path() = encodeURLPathPart()

    @Serializable private data class InteractionBatch(val events: List<Interaction>)
    @Serializable private data class UploadRequest(
        @SerialName("content_type") val contentType: String,
        @SerialName("size_bytes") val sizeBytes: Long,
    )
    @Serializable private data class FeedbackBody(
        val kind: String,
        val score: Int? = null,
        val body: String? = null,
        val screen: String? = null,
        val platform: String,
        @SerialName("app_version") val appVersion: String? = null,
    )
    @Serializable private data class RsvpBody(val status: String)
    @Serializable private data class CaptionBody(val caption: String)
    @Serializable private data class ProfileUpdate(
        val username: String? = null,
        @SerialName("display_name") val displayName: String? = null,
        val bio: String? = null,
    )
    @Serializable private data class InterestIds(@SerialName("interest_ids") val interestIds: List<Int>)
    @Serializable private data class StartConversation(@SerialName("user_id") val userId: String)
    @Serializable private data class UnreadCount(@SerialName("unread_count") val unreadCount: Int)
    @Serializable private data class SendBody(val body: String)
    @Serializable private data class TagBody(@SerialName("user_ids") val userIds: List<String>)
    @Serializable private data class InviteBody(@SerialName("user_ids") val userIds: List<String>)
    @Serializable private data class DeviceBody(val platform: String, val locale: String)
    @Serializable private data class ModerationBody(
        @SerialName("target_type") val targetType: String,
        @SerialName("target_id") val targetId: String,
        val action: String,
        val note: String? = null,
    )
    @Serializable private data class ReportBody(
        @SerialName("target_type") val targetType: String,
        @SerialName("target_id") val targetId: String,
        val reason: String,
    )

    internal companion object {
        // Leaves out nulls so PATCH /me only changes the fields that were passed.
        val json = Json { ignoreUnknownKeys = true; explicitNulls = false }

        fun errorMessage(status: HttpStatusCode, text: String): String {
            val message = runCatching { json.decodeFromString<JsonObject>(text)["message"]?.jsonPrimitive?.contentOrNull }
                .getOrNull()
            return when {
                status.value >= 500 -> t("Something went wrong on our side. Try again in a moment.")
                message != null -> message
                else -> t("Request failed ({status})", "status" to status.value)
            }
        }
    }
}

/** The feed snapshot behind a cursor has expired; reload from the top. */
class FeedExpiredException : Exception("The feed has moved on")

enum class ReportTarget(val wire: String) { Post("post"), Event("event"), User("user"), Message("message"), Comment("comment") }

enum class ModerationAction(val wire: String) {
    Remove("remove"), Restore("restore"), Dismiss("dismiss"), RemovePicture("remove_picture"), DeleteAccount("delete_account"),
}
