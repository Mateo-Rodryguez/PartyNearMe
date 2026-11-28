package com.partynearme.core.model

import com.partynearme.core.i18n.t
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

// Mirrors the API's JSON. Timestamps stay ISO-8601 strings; screens format them.

@Serializable
data class Person(
    val id: String,
    val username: String? = null,
    @SerialName("display_name") val displayName: String? = null,
    /** Small profile picture, once one is set and checked. */
    @SerialName("avatar_url") val avatarUrl: String? = null,
) {
    val name: String get() = displayName ?: username?.let { "@$it" } ?: t("Someone")
}

/**
 * A heart next to the name: "taken" (in a relationship), "talking" (talking to
 * someone, still single) or "single" (looking). Null shows nothing.
 */
enum class RelationshipStatus(val wire: String) {
    Taken("taken"), Talking("talking"), Single("single");

    companion object {
        fun of(wire: String?): RelationshipStatus? = entries.firstOrNull { it.wire == wire }
    }
}

@Serializable
data class OwnProfile(
    val id: String,
    val username: String? = null,
    @SerialName("display_name") val displayName: String? = null,
    val bio: String? = null,
    @SerialName("avatar_url") val avatarUrl: String? = null,
    @SerialName("relationship_status") val relationshipStatus: String? = null,
    @SerialName("created_at") val createdAt: String,
    @SerialName("interest_ids") val interestIds: List<Int> = emptyList(),
    @SerialName("is_moderator") val isModerator: Boolean = false,
    /** Has the founding member badge. */
    @SerialName("founding_member") val foundingMember: Boolean = false,
)

@Serializable
data class PublicProfile(
    val id: String,
    val username: String? = null,
    @SerialName("display_name") val displayName: String? = null,
    val bio: String? = null,
    @SerialName("avatar_url") val avatarUrl: String? = null,
    @SerialName("relationship_status") val relationshipStatus: String? = null,
    /** Has the founding member badge, given by hand to people who helped shape Meetbry early on. */
    @SerialName("founding_member") val foundingMember: Boolean = false,
    /** Parties hosted plus parties said "going" to. */
    val parties: Int = 0,
    val followers: Int,
    val following: Int,
    @SerialName("is_following") val isFollowing: Boolean,
    @SerialName("is_blocked") val isBlocked: Boolean = false,
)

/** Someone in a list: search results, followers, following, blocked accounts. */
@Serializable
data class ListedPerson(
    val id: String,
    val username: String? = null,
    @SerialName("display_name") val displayName: String? = null,
    @SerialName("avatar_url") val avatarUrl: String? = null,
    @SerialName("relationship_status") val relationshipStatus: String? = null,
    @SerialName("is_following") val isFollowing: Boolean = false,
) {
    val name: String get() = displayName ?: username?.let { "@$it" } ?: t("Someone")
}

@Serializable
data class PeoplePage(val users: List<ListedPerson>, @SerialName("next_cursor") val nextCursor: String? = null)

/** Settings kept on the server: who can message the user and which push notifications they get. */
@Serializable
data class AccountSettings(
    /** "everyone" or "following". */
    @SerialName("messages_from") val messagesFrom: String = "everyone",
    @SerialName("push_messages") val pushMessages: Boolean = true,
    @SerialName("push_rsvps") val pushRsvps: Boolean = true,
    @SerialName("push_reminders") val pushReminders: Boolean = true,
    @SerialName("push_comments") val pushComments: Boolean = true,
    /** Who sees the parties the user is going to: "mutual" (people who follow each other), "followers" or "nobody". */
    @SerialName("rsvps_visible_to") val rsvpsVisibleTo: String = "mutual",
)

/** Something the user wrote in Send feedback, and what happened to it (GET /feedback/mine). */
@Serializable
data class MyFeedback(
    val id: String,
    /** love, problem or idea. */
    val kind: String,
    val body: String,
    /** received, planned or shipped. */
    val status: String,
    /** We marked it as one of the most helpful messages. */
    val helpful: Boolean = false,
    /** A short reply from us. */
    val note: String? = null,
    @SerialName("created_at") val createdAt: String,
)

@Serializable
data class MyFeedbackPage(val items: List<MyFeedback>)

/** A Send feedback message in the moderators' list (GET /moderation/feedback). */
@Serializable
data class FeedbackItem(
    val id: String,
    val kind: String,
    val body: String,
    val status: String,
    val helpful: Boolean = false,
    val note: String? = null,
    val screen: String? = null,
    val platform: String = "",
    @SerialName("app_version") val appVersion: String? = null,
    @SerialName("created_at") val createdAt: String,
    /** Null when the sender deleted their account. */
    val sender: FeedbackSender? = null,
)

@Serializable
data class FeedbackSender(
    val id: String,
    val username: String? = null,
    @SerialName("display_name") val displayName: String? = null,
    @SerialName("avatar_url") val avatarUrl: String? = null,
    @SerialName("founding_member") val foundingMember: Boolean = false,
) {
    val name: String get() = displayName ?: username?.let { "@$it" } ?: "Someone"
}

@Serializable
data class FeedbackItemPage(val items: List<FeedbackItem>)

/** Something people reported, with all its open reports, for moderators. */
@Serializable
data class ReportedItem(
    @SerialName("target_type") val targetType: String,
    @SerialName("target_id") val targetId: String,
    @SerialName("report_count") val reportCount: Int,
    val reasons: List<String> = emptyList(),
    @SerialName("first_reported_at") val firstReportedAt: String,
    /** Null when it was deleted after being reported. */
    val preview: ReportedPreview? = null,
)

@Serializable
data class ReportedPreview(
    val title: String,
    val body: String? = null,
    @SerialName("image_url") val imageUrl: String? = null,
    val status: String? = null,
    @SerialName("user_id") val userId: String? = null,
)

@Serializable
data class ModerationQueue(val items: List<ReportedItem>)

@Serializable
data class UploadId(@SerialName("upload_id") val uploadId: String)

@Serializable
data class Interest(val id: Int, val slug: String, val name: String)

@Serializable
data class Media(
    val position: Int,
    val url: String? = null,
    val thumbnails: Map<String, String> = emptyMap(),
    val width: Int? = null,
    val height: Int? = null,
    val blurhash: String? = null,
) {
    /** Picks the smallest size that is at least [minWidth] wide, falling back to the full image. */
    fun urlFor(minWidth: Int): String? =
        thumbnails.entries
            .mapNotNull { (size, url) -> size.toIntOrNull()?.let { it to url } }
            .sortedBy { it.first }
            .firstOrNull { it.first >= minWidth }?.second
            ?: url
}

@Serializable
data class Post(
    val id: String,
    val author: Person,
    @SerialName("event_id") val eventId: String? = null,
    @SerialName("event_title") val eventTitle: String? = null,
    val caption: String? = null,
    @SerialName("place_name") val placeName: String? = null,
    val lat: Double? = null,
    val lng: Double? = null,
    val status: String,
    @SerialName("like_count") val likeCount: Int,
    @SerialName("comment_count") val commentCount: Int = 0,
    @SerialName("liked_by_me") val likedByMe: Boolean,
    @SerialName("saved_by_me") val savedByMe: Boolean = false,
    val media: List<Media> = emptyList(),
    /** People tagged in the photos. */
    val tags: List<TaggedPerson> = emptyList(),
    @SerialName("created_at") val createdAt: String,
)

@Serializable
data class TaggedPerson(
    val id: String,
    val username: String? = null,
    @SerialName("display_name") val displayName: String? = null,
) {
    val name: String get() = displayName ?: username?.let { "@$it" } ?: t("Someone")
}

@Serializable
data class PostPage(
    val posts: List<Post>,
    @SerialName("next_cursor") val nextCursor: String? = null,
    /** Which ranked list this is (GET /feed), sent back with impressions so ranking can be measured. */
    @SerialName("serve_id") val serveId: String? = null,
)

@Serializable
data class Event(
    val id: String,
    val organiser: Person,
    val title: String,
    val description: String? = null,
    @SerialName("starts_at") val startsAt: String,
    @SerialName("ends_at") val endsAt: String? = null,
    @SerialName("venue_name") val venueName: String? = null,
    val lat: Double,
    val lng: Double,
    @SerialName("cover_url") val coverUrl: String? = null,
    /** The kind of party, one of the interests; null when the host didn't pick one. */
    @SerialName("interest_id") val interestId: Int? = null,
    val status: String,
    @SerialName("going_count") val goingCount: Int,
    @SerialName("interested_count") val interestedCount: Int,
    /** "going", "interested", or "requested" while a private party's host hasn't answered. */
    @SerialName("my_rsvp") val myRsvp: String? = null,
    /** Off Nearby; the venue shows only to the host and approved guests. */
    @SerialName("is_private") val isPrivate: Boolean = false,
    /** You can't see the venue yet; lat and lng are only the rough area. */
    @SerialName("details_hidden") val detailsHidden: Boolean = false,
    /** Requests waiting for your answer, on your own private party. */
    @SerialName("requested_count") val requestedCount: Int = 0,
    @SerialName("ticket_url") val ticketUrl: String? = null,
    /** The party's share link token (meetbry.com/i/<token>); a private party's only reaches its host. Null when turned off. */
    @SerialName("share_token") val shareToken: String? = null,
    @SerialName("saved_by_me") val savedByMe: Boolean = false,
    /** Up to three people the user follows who are going. */
    @SerialName("friends_going") val friendsGoing: List<Person> = emptyList(),
    @SerialName("friends_going_count") val friendsGoingCount: Int = 0,
    /** The party's group chat, when you're in it (the host and people going). */
    @SerialName("chat_id") val chatId: String? = null,
    /** You've been checked in at the party (by the host, or your own "I'm here"). */
    @SerialName("checked_in_by_me") val checkedInByMe: Boolean = false,
    @SerialName("created_at") val createdAt: String,
    @SerialName("distance_m") val distanceM: Int? = null,
    /** Why For you recommends it, ready to show; only on GET /events/for-you. */
    val reason: Reason? = null,
)

/** "Because you like Music", "2 people you follow are going"... written by the server. */
@Serializable
data class Reason(val kind: String, val text: String)

/** Parties ranked by what this person likes (docs/recommendations.md). One page. */
@Serializable
data class ForYouPage(val events: List<Event>, @SerialName("serve_id") val serveId: String)

@Serializable
data class EventList(val events: List<Event>)

@Serializable
data class EventPage(val events: List<Event>, @SerialName("next_cursor") val nextCursor: String? = null)

@Serializable
data class NewEvent(
    val title: String,
    val description: String? = null,
    @SerialName("starts_at") val startsAt: String,
    @SerialName("ends_at") val endsAt: String? = null,
    @SerialName("venue_name") val venueName: String? = null,
    @SerialName("interest_id") val interestId: Int? = null,
    @SerialName("is_private") val isPrivate: Boolean = false,
    @SerialName("ticket_url") val ticketUrl: String? = null,
    val lat: Double,
    val lng: Double,
    val publish: Boolean = true,
)

/**
 * Changes to a party. Only the fields that are set are sent; [description] and
 * [venueName] are cleared by sending an empty string.
 */
@Serializable
data class EventUpdate(
    val title: String? = null,
    val description: String? = null,
    @SerialName("starts_at") val startsAt: String? = null,
    @SerialName("ends_at") val endsAt: String? = null,
    @SerialName("venue_name") val venueName: String? = null,
    @SerialName("interest_id") val interestId: Int? = null,
    @SerialName("is_private") val isPrivate: Boolean? = null,
    /** An empty string removes the link. */
    @SerialName("ticket_url") val ticketUrl: String? = null,
    val lat: Double? = null,
    val lng: Double? = null,
    /** "published" or "cancelled". */
    val status: String? = null,
)

@Serializable
data class UploadTicket(
    @SerialName("upload_id") val uploadId: String,
    @SerialName("upload_url") val uploadUrl: String,
    val headers: Map<String, String>,
)

/** A comment under a post. */
@Serializable
data class Comment(
    val id: String,
    @SerialName("post_id") val postId: String,
    val author: Person,
    val body: String,
    /** "hidden" only reaches the comment's author, after moderation took it down. */
    val status: String = "visible",
    /** The author, or the post's author, may delete it. */
    @SerialName("can_delete") val canDelete: Boolean = false,
    @SerialName("created_at") val createdAt: String,
)

@Serializable
data class CommentPage(val comments: List<Comment>, @SerialName("next_cursor") val nextCursor: String? = null)

@Serializable
data class NewPost(
    @SerialName("upload_ids") val uploadIds: List<String>,
    val caption: String? = null,
    @SerialName("event_id") val eventId: String? = null,
    val lat: Double? = null,
    val lng: Double? = null,
    @SerialName("place_name") val placeName: String? = null,
    @SerialName("tag_ids") val tagIds: List<String>? = null,
)

@Serializable
data class Message(
    val id: String,
    @SerialName("conversation_id") val conversationId: String,
    @SerialName("sender_id") val senderId: String,
    val body: String,
    @SerialName("created_at") val createdAt: String,
    /** Set on a party invite: the party the message is about. */
    @SerialName("event_id") val eventId: String? = null,
)

/** How a batch of party invites went: people who can't be messaged are skipped. */
@Serializable
data class InviteResult(val sent: Int, val skipped: Int)

@Serializable
data class Conversation(
    val id: String,
    /** The other person in a one-to-one chat; null in a party's group chat. */
    val other: Person? = null,
    /** Set for a party's group chat. */
    val party: ChatParty? = null,
    /** Everyone in a party chat, for names on messages; empty in one-to-one chats. */
    val members: List<Person> = emptyList(),
    /** People you blocked in this party chat: their messages stay hidden. */
    @SerialName("hidden_sender_ids") val hiddenSenderIds: List<String> = emptyList(),
    @SerialName("last_message") val lastMessage: Message? = null,
    @SerialName("unread_count") val unreadCount: Int,
    @SerialName("last_message_at") val lastMessageAt: String? = null,
)

/** A party's guest list, for its host. */
@Serializable
data class GuestList(val requested: List<Person>, val going: List<Guest>)

/** Someone going, with whether they've arrived. */
@Serializable
data class Guest(
    val id: String,
    val username: String? = null,
    @SerialName("display_name") val displayName: String? = null,
    @SerialName("avatar_url") val avatarUrl: String? = null,
    /** Ticked off at the door, or checked in themselves. */
    @SerialName("checked_in") val checkedIn: Boolean = false,
) {
    val person: Person get() = Person(id, username, displayName, avatarUrl)
    val name: String get() = person.name

    companion object {
        fun of(person: Person, checkedIn: Boolean = false) =
            Guest(person.id, person.username, person.displayName, person.avatarUrl, checkedIn)
    }
}

@Serializable
data class ChatParty(val id: String, val title: String, @SerialName("cover_url") val coverUrl: String? = null)

@Serializable
data class ConversationPage(
    val conversations: List<Conversation>,
    @SerialName("next_cursor") val nextCursor: String? = null,
)

@Serializable
data class MessagePage(val messages: List<Message>, @SerialName("has_more") val hasMore: Boolean)

/** Something that happened to the user: a like, a comment, a new follower, an RSVP or a party reminder. */
@Serializable
data class Notification(
    val id: String,
    /**
     * "like", "comment", "tag", "follow", "rsvp", "request", "reminder",
     * "feedback_shipped" (something they asked for is in the app; commentText is
     * what they wrote) or "founding" (they got the badge); unknown types are skipped.
     */
    val type: String,
    val actor: Person? = null,
    /** What they wrote, for comments. */
    @SerialName("comment_text") val commentText: String? = null,
    @SerialName("post_id") val postId: String? = null,
    @SerialName("post_thumbnail_url") val postThumbnailUrl: String? = null,
    @SerialName("event_id") val eventId: String? = null,
    @SerialName("event_title") val eventTitle: String? = null,
    @SerialName("event_cover_url") val eventCoverUrl: String? = null,
    @SerialName("created_at") val createdAt: String,
    val unread: Boolean = false,
)

@Serializable
data class NotificationPage(
    val notifications: List<Notification>,
    @SerialName("unread_count") val unreadCount: Int = 0,
)

/** What the user saw or did, reported in batches for ranking. */
@Serializable
data class Interaction(
    val kind: String,
    @SerialName("post_id") val postId: String? = null,
    @SerialName("event_id") val eventId: String? = null,
    @SerialName("dwell_ms") val dwellMs: Long? = null,
    /** Where it happened: for_you_parties, nearby, feed, profile, saved, search or other. */
    val surface: String? = null,
    /** The ranked list it was in, from GET /feed or GET /events/for-you. */
    @SerialName("serve_id") val serveId: String? = null,
    /** Its place in that list, from 0. */
    val position: Int? = null,
)

/** A party's share link token after the host renews it or turns it off (null). */
@Serializable
data class ShareLinkState(@SerialName("share_token") val shareToken: String? = null)
