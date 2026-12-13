package com.partynearme.demo

import androidx.compose.runtime.Composable
import com.partynearme.core.AppConfig
import com.partynearme.core.PartyNearMe
import com.partynearme.core.auth.MemorySessionStore
import com.partynearme.core.auth.Session
import com.partynearme.core.model.LatLng
import com.partynearme.ui.DemoSetup
import com.partynearme.ui.LocationProvider
import com.partynearme.ui.Navigator
import com.partynearme.ui.PickedPhoto
import com.partynearme.ui.Platform
import com.partynearme.ui.Route
import com.partynearme.ui.Tab
import io.ktor.client.engine.mock.MockEngine
import io.ktor.client.engine.mock.respond
import io.ktor.http.HttpHeaders
import io.ktor.http.HttpMethod
import io.ktor.http.HttpStatusCode
import io.ktor.http.headersOf
import kotlin.time.Clock
import kotlin.time.Duration
import kotlin.time.Duration.Companion.days
import kotlin.time.Duration.Companion.hours
import kotlin.time.Duration.Companion.minutes

/**
 * Sample data for debug builds on Android and iOS: opens the app at the named screen
 * with no server or account needed. CI uses it to screenshot every screen.
 */
object Demo {
    fun setUp(screen: String): DemoSetup {
        val signedIn = screen != "sign_in"
        val session = Session("demo-token", "demo-refresh", Long.MAX_VALUE / 2, ME, "mateo@example.com")
        val core = PartyNearMe(
            AppConfig("https://api.demo", "https://auth.demo", "demo"),
            MemorySessionStore(if (signedIn) session else null),
            MockEngine { request ->
                val (status, body) = FakeApi.handle(request.method, request.url.encodedPath)
                respond(body, status, headersOf(HttpHeaders.ContentType, "application/json"))
            },
        )
        // The first-run walkthrough only shows on its own screenshot.
        core.preferences.update { it.copy(walkthroughDone = screen != "walkthrough") }
        val nav = Navigator()
        when (screen) {
            "nearby" -> nav.select(Tab.Nearby)
            "event" -> { nav.select(Tab.Nearby); nav.open(Route.Event("e1")) }
            "new_event" -> { nav.select(Tab.Nearby); nav.open(Route.NewEvent()) }
            "map_picker" -> { nav.select(Tab.Nearby); nav.open(Route.NewEvent(pickOnMap = true)) }
            "post" -> nav.select(Tab.Post)
            "inbox" -> nav.select(Tab.Chat)
            "chat" -> { nav.select(Tab.Chat); nav.open(Route.Chat("c1", "@sam")) }
            "guests" -> { nav.select(Tab.Nearby); nav.open(Route.Guests("e1", "Rooftop Sunset Party")) }
            "insights" -> { nav.select(Tab.Nearby); nav.open(Route.Insights("e1")) }
            "party-chat" -> { nav.select(Tab.Chat); nav.open(Route.Chat("c3", "Rooftop Sunset Party")) }
            "profile" -> nav.select(Tab.Me)
            "user" -> nav.open(Route.User(SAM))
            "notifications" -> nav.open(Route.Notifications)
            "moderation" -> { nav.select(Tab.Me); nav.open(Route.Moderation) }
            "settings" -> { nav.select(Tab.Me); nav.open(Route.Settings()) }
            "relationship" -> { nav.select(Tab.Me); nav.open(Route.Settings(relationshipPicker = true)) }
            "search" -> nav.open(Route.Search("sa"))
            "followers" -> { nav.select(Tab.Me); nav.open(Route.People(ME, followers = true, title = "@mateo")) }
            "saved" -> { nav.select(Tab.Me); nav.open(Route.Saved) }
            "comments" -> nav.open(Route.Comments("p1"))
            "edit-party" -> { nav.select(Tab.Nearby); nav.open(Route.EditEvent("e1")) }
            "invite" -> { nav.select(Tab.Nearby); nav.open(Route.Invite("e1", "Rooftop Sunset Party")) }
        }
        return DemoSetup(core, DemoPlatform, nav)
    }
}

private object DemoPlatform : Platform {
    @Composable
    override fun rememberPhotoPicker(maxPhotos: Int, onPicked: (List<PickedPhoto>) -> Unit): () -> Unit = {}

    @Composable
    override fun rememberCamera(onTaken: (PickedPhoto) -> Unit): (() -> Unit)? = null

    @Composable
    override fun rememberLocationProvider() = LocationProvider { LatLng(51.5136, -0.1365) }

    @Composable
    override fun rememberPushTokenProvider(): suspend () -> String? = { null }

    override suspend fun openSignIn(url: String, callbackScheme: String): String? = null

    override val pushPlatform = "android"
}

private const val ME = "00000000-0000-4000-8000-000000000001"
private const val SAM = "00000000-0000-4000-8000-000000000002"
private const val ALEX = "00000000-0000-4000-8000-000000000003"

private object FakeApi {
    private fun ago(d: Duration) = (Clock.System.now() - d).toString()
    private fun ahead(d: Duration) = (Clock.System.now() + d).toString()
    private fun person(id: String, username: String, name: String, avatar: String? = null) =
        """{"id":"$id","username":"$username","display_name":"$name","avatar_url":${avatar?.let { "\"$it\"" }}}"""

    /** Someone in a list, with their heart and whether you follow them. */
    private fun listed(id: String, username: String, name: String, seed: String?, heart: String?, following: Boolean) =
        """{"id":"$id","username":"$username","display_name":"$name",
           "avatar_url":${seed?.let { "\"https://picsum.photos/seed/$it/200/200\"" }},
           "relationship_status":${heart?.let { "\"$it\"" }},"is_following":$following}"""

    private val people get() = listOf(
        listed(SAM, "sam", "Sam Rivera", "sam-avatar", "taken", true),
        listed("00000000-0000-4000-8000-000000000010", "samira.k", "Samira Khan", "samira", "single", false),
        listed("00000000-0000-4000-8000-000000000011", "sasha_dj", "Sasha Novak", "sasha", null, false),
        listed(ALEX, "alex", "Alex Chen", "alex-avatar", "talking", true),
        listed("00000000-0000-4000-8000-000000000012", "salsa.nights", "Salsa Nights London", null, null, false),
    ).joinToString(",")

    private const val SAM_AVATAR = "https://picsum.photos/seed/sam-avatar/200/200"
    private const val ALEX_AVATAR = "https://picsum.photos/seed/alex-avatar/200/200"
    private val sam = person(SAM, "sam", "Sam Rivera", SAM_AVATAR)
    private val alex = person(ALEX, "alex", "Alex Chen", ALEX_AVATAR)
    private val mateo = person(ME, "mateo", "Mateo")

    private fun photo(seed: String, w: Int, h: Int) =
        """{"position":0,"url":"https://picsum.photos/seed/$seed/$w/$h",
           "thumbnails":{"320":"https://picsum.photos/seed/$seed/320/${320 * h / w}"},
           "width":$w,"height":$h,"blurhash":null}"""

    private fun post(id: String, author: String, caption: String, likes: Int, liked: Boolean, age: Duration, media: String,
                     place: String? = null, status: String = "visible", party: Pair<String, String>? = null,
                     saved: Boolean = false, comments: Int = 0, tags: String = "") =
        """{"id":"$id","author":$author,"event_id":${party?.let { "\"${it.first}\"" }},
           "event_title":${party?.let { "\"${it.second}\"" }},"caption":"$caption",
           "place_name":${place?.let { "\"$it\"" }},"lat":null,"lng":null,"status":"$status","like_count":$likes,
           "comment_count":$comments,"liked_by_me":$liked,"saved_by_me":$saved,"media":[$media],"tags":[$tags],
           "created_at":"${ago(age)}"}"""

    private val feedPosts get() = listOf(
        post("p1", sam, "Best night of the summer", 128, true, 42.minutes,
            listOf(photo("party1", 1080, 1350), photo("party4", 1080, 1350), photo("party5", 1080, 1350)).joinToString(","),
            "Fabric, London", party = "e1" to "Rooftop Sunset Party", saved = true, comments = 3,
            tags = """{"id":"$ME","username":"mateo","display_name":"Mateo"},
                {"id":"$ALEX","username":"alex","display_name":"Alex Chen"}"""),
        post("p2", alex, "Warming up for Saturday", 37, false, 5.hours, photo("party2", 1080, 1080)),
        post("p3", sam, "Sunset session on the roof", 412, false, 2.days, photo("party3", 1350, 1080), "Shoreditch"),
    ).joinToString(",")

    private val savedPosts get() = listOf(
        post("p1", sam, "Best night of the summer", 128, true, 42.minutes, photo("party1", 1080, 1350), saved = true),
        post("p7", alex, "Lights", 64, false, 3.days, photo("party6", 1080, 1080), saved = true),
        post("p8", sam, "Crowd", 230, true, 5.days, photo("party7", 1080, 1080), saved = true),
        post("p9", alex, "Afters", 18, false, 8.days, photo("party8", 1080, 1080), saved = true),
    ).joinToString(",")

    private val myPosts get() = listOf(
        post("p4", mateo, "First post", 12, false, 1.days, photo("mine1", 1080, 1080)),
        post("p5", mateo, "Just uploaded", 0, false, 1.minutes, photo("mine2", 1080, 1080), status = "pending"),
        post("p6", mateo, "Throwback", 51, false, 9.days, photo("mine3", 1080, 1080)),
    ).joinToString(",")

    private fun event(id: String, title: String, venue: String, starts: Duration, going: Int, interested: Int,
                      mine: String?, distance: Int, cover: String?, saved: Boolean = false,
                      friends: List<String> = emptyList(), friendCount: Int = friends.size) =
        """{"id":"$id","organiser":$sam,"title":"$title","description":"Bring your friends. Doors at 9, music until late.",
           "starts_at":"${ahead(starts)}","ends_at":"${ahead(starts + 5.hours)}","venue_name":"$venue",
           "lat":51.51,"lng":-0.13,"cover_url":${cover?.let { "\"https://picsum.photos/seed/$it/1280/800\"" }},"status":"published","going_count":$going,
           "interested_count":$interested,"my_rsvp":${mine?.let { "\"$it\"" }},"saved_by_me":$saved,"created_at":"${ago(2.days)}",
           "friends_going":[${friends.joinToString(",")}],"friends_going_count":$friendCount,"distance_m":$distance,
           "chat_id":${if (mine == "going") "\"c3\"" else "null"}}"""

    private val events get() = listOf(
        event("e1", "Rooftop Sunset Party", "Skyline Bar", 6.hours, 42, 17, "going", 650, cover = "rooftop",
            friends = listOf(alex), friendCount = 3),
        event("e2", "House Night", "Warehouse 9", 1.days + 3.hours, 120, 48, null, 2300, cover = "house-night", saved = true),
        // No cover: shows the gradient parties get until their host adds a photo.
        event("e3", "Student Mixer", "Union Hall", 3.days, 18, 30, "interested", 4100, cover = null),
    )

    private fun message(id: Int, from: String, body: String, age: Duration, event: String? = null) =
        """{"id":"$id","conversation_id":"c1","sender_id":"$from","body":"$body","created_at":"${ago(age)}",
           "event_id":${event?.let { "\"$it\"" }}}"""

    private val messages get() = listOf(
        message(105, SAM, "See you there!", 2.minutes),
        message(104, ME, "Perfect, I'll grab the tickets", 5.minutes),
        message(103, SAM, "Doors at 9, let's meet at 8:45", 7.minutes),
        message(102, ME, "Yes! What time?", 12.minutes),
        message(101, SAM, "Are you coming to the rooftop party tonight?", 20.minutes),
        message(100, SAM, "You're invited to Rooftop Sunset Party", 21.minutes, event = "e1"),
    ).joinToString(",")

    private val partyChat get() =
        """{"id":"c3","other":null,"party":{"id":"e1","title":"Rooftop Sunset Party",
            "cover_url":"https://picsum.photos/seed/rooftop/150/150"},"members":[$sam,$alex,$mateo],"hidden_sender_ids":[],
            "last_message":{"id":"120","conversation_id":"c3","sender_id":"$ALEX","body":"Who's bringing speakers?",
            "created_at":"${ago(1.minutes)}"},"unread_count":2,"last_message_at":"${ago(1.minutes)}"}"""

    private val conversations get() =
        """{"conversations":[$partyChat,
           {"id":"c1","other":$sam,"last_message":${message(105, SAM, "See you there!", 2.minutes)},
            "unread_count":1,"last_message_at":"${ago(2.minutes)}"},
           {"id":"c2","other":$alex,"last_message":{"id":"90","conversation_id":"c2","sender_id":"$ME",
            "body":"Thanks for the invite","created_at":"${ago(1.days)}"},"unread_count":0,
            "last_message_at":"${ago(1.days)}"}],"next_cursor":null}"""

    private fun notification(type: String, actor: String?, age: Duration, unread: Boolean, post: String? = null,
                             thumb: String? = null, event: String? = null, title: String? = null, cover: String? = null,
                             text: String? = null) =
        """{"id":"$type:$age","type":"$type","actor":$actor,"post_id":${post?.let { "\"$it\"" }},
           "comment_text":${text?.let { "\"$it\"" }},
           "post_thumbnail_url":${thumb?.let { "\"https://picsum.photos/seed/$it/150/150\"" }},
           "event_id":${event?.let { "\"$it\"" }},"event_title":${title?.let { "\"$it\"" }},
           "event_cover_url":${cover?.let { "\"https://picsum.photos/seed/$it/150/150\"" }},
           "created_at":"${ago(age)}","unread":$unread}"""

    private fun comment(id: String, author: String, body: String, age: Duration, canDelete: Boolean) =
        """{"id":"$id","post_id":"p1","author":$author,"body":"$body","status":"visible",
           "can_delete":$canDelete,"created_at":"${ago(age)}"}"""

    private val comments get() = listOf(
        comment("c3", mateo, "Count me in next time", 3.minutes, true),
        comment("c2", alex, "That sunset though", 20.minutes, false),
        comment("c1", sam, "Thanks for coming everyone!", 40.minutes, false),
    ).joinToString(",")

    private val notifications get() = listOf(
        notification("like", sam, 4.minutes, true, post = "p4", thumb = "mine1"),
        notification("request", alex, 6.minutes, true, event = "e1", title = "Rooftop Sunset Party", cover = "rooftop"),
        notification("tag", sam, 8.minutes, true, post = "p1", thumb = "party1"),
        notification("comment", alex, 12.minutes, true, post = "p4", thumb = "mine1", text = "Saving this for Saturday"),
        notification("rsvp", alex, 25.minutes, true, event = "e1", title = "Rooftop Sunset Party", cover = "rooftop"),
        notification("reminder", null, 2.hours, true, event = "e1", title = "Rooftop Sunset Party", cover = "rooftop"),
        notification("feedback_shipped", null, 5.hours, true, text = "Let me filter parties by music"),
        notification("follow", alex, 1.days, false),
        notification("founding", null, 1.days, false),
        notification("like", alex, 2.days, false, post = "p6", thumb = "mine3"),
        notification("follow", sam, 6.days, false),
    ).joinToString(",")

    /** The parties as For you shows them, each with the line saying why. */
    private val forYou get() = events.mapIndexed { i, e ->
        val reason = listOf("Because you like Music", "From someone you follow", "Close to you").getOrNull(i)
        if (reason == null) e else e.trimEnd().dropLast(1) + ""","reason":{"kind":"demo","text":"$reason"}}"""
    }

    fun handle(method: HttpMethod, path: String): Pair<HttpStatusCode, String> = when {
        path == "/me" -> HttpStatusCode.OK to """{"id":"$ME","username":"mateo","display_name":"Mateo",
            "bio":"Building Meetbry","avatar_url":null,"relationship_status":"talking",
            "created_at":"${ago(30.days)}","interest_ids":[1,3],"is_moderator":true}"""
        path == "/me/settings" -> HttpStatusCode.OK to """{"messages_from":"everyone","push_messages":true,
            "push_rsvps":true,"push_reminders":false}"""
        path == "/me/blocks" -> HttpStatusCode.OK to """{"users":[]}"""
        path == "/me/saved/posts" -> HttpStatusCode.OK to """{"posts":[$savedPosts],"next_cursor":null}"""
        path == "/me/saved/events" -> HttpStatusCode.OK to """{"events":[${events[1]}]}"""
        path == "/interests" -> HttpStatusCode.OK to """[{"id":1,"slug":"music","name":"Music"},{"id":2,"slug":"sports","name":"Sports"},
            {"id":3,"slug":"fitness","name":"Fitness"},{"id":4,"slug":"food","name":"Food"},{"id":5,"slug":"travel","name":"Travel"},
            {"id":6,"slug":"tech","name":"Tech"},{"id":7,"slug":"fashion","name":"Fashion"},{"id":8,"slug":"art","name":"Art"},
            {"id":9,"slug":"gaming","name":"Gaming"},{"id":10,"slug":"other","name":"Other"}]"""
        path == "/users/search" -> HttpStatusCode.OK to """{"users":[$people]}"""
        path.endsWith("/followers") || path.endsWith("/following") ->
            HttpStatusCode.OK to """{"users":[$people],"next_cursor":null}"""
        path.matches(Regex("/posts/[^/]+/comments")) && method == HttpMethod.Get ->
            HttpStatusCode.OK to """{"comments":[$comments],"next_cursor":null}"""
        path == "/feed" -> HttpStatusCode.OK to """{"posts":[$feedPosts],"next_cursor":null}"""
        path == "/interactions" -> HttpStatusCode.Accepted to ""
        path == "/users/$ME/posts" -> HttpStatusCode.OK to """{"posts":[$myPosts],"next_cursor":null}"""
        path.matches(Regex("/users/[^/]+/posts")) -> HttpStatusCode.OK to """{"posts":[$feedPosts],"next_cursor":null}"""
        path == "/users/$ME" -> HttpStatusCode.OK to """{"id":"$ME","username":"mateo","display_name":"Mateo",
            "bio":"Building Meetbry","avatar_url":null,"relationship_status":"talking","parties":37,
            "followers":214,"following":180,"is_following":false}"""
        path.startsWith("/users/") -> HttpStatusCode.OK to """{"id":"$SAM","username":"sam","display_name":"Sam Rivera",
            "bio":"DJ and party host in London","avatar_url":"$SAM_AVATAR","relationship_status":"taken","parties":142,
            "followers":1890,"following":312,"is_following":true,"founding_member":true}"""
        path == "/events/for-you" -> HttpStatusCode.OK to """{"events":[${forYou.joinToString(",")}],
            "serve_id":"00000000-0000-0000-0000-000000000000"}"""
        path == "/events/nearby" -> HttpStatusCode.OK to """{"events":[${events.joinToString(",")}],"next_cursor":null}"""
        path.matches(Regex("/events/[^/]+/posts")) -> HttpStatusCode.OK to """{"posts":[$feedPosts],"next_cursor":null}"""
        path.endsWith("/guests") -> HttpStatusCode.OK to """{"requested":[$alex],"going":[$sam,$mateo]}"""
        path.endsWith("/check-in") -> HttpStatusCode.NoContent to ""
        path.endsWith("/insights") -> HttpStatusCode.OK to """{"tier":"free","pro_included":true,"started":true,
            "summary":{"seen_by":180,"opened_by":64,"saves":9,"shares":5,"link_opens":31,"invites_sent":12,"going":42,
              "interested":15,"requested":1,"checked_in":31,"show_up_rate":0.738},
            "pro":{"rsvp_timing":[{"bucket":"over_3_weeks","going":2},{"bucket":"1_3_weeks","going":9},
              {"bucket":"2_7_days","going":14},{"bucket":"1_2_days","going":8},{"bucket":"last_day","going":9}],
              "arrivals":[{"at":"${ago(3.hours)}","count":4},{"at":"${ago(150.minutes)}","count":12},
              {"at":"${ago(2.hours)}","count":9},{"at":"${ago(90.minutes)}","count":6}],
              "peak_arrival":"${ago(150.minutes)}",
              "sources":[{"source":"invite","guests":14},{"source":"for_you","guests":12},{"source":"nearby","guests":9},
              {"source":"other","guests":7}],
              "repeat_guests":11,
              "previous":{"events":[{"id":"e2","title":"Warehouse Techno","starts_at":"${ago(7.days)}","going":30,
                "checked_in":22,"opened_by":50}],"avg_going":30,"avg_checked_in":22,"avg_opened_by":50}}}"""
        path.endsWith("/tags/me") -> HttpStatusCode.NoContent to ""
        path.endsWith("/invites") -> HttpStatusCode.OK to """{"sent":2,"skipped":0}"""
        path.startsWith("/events/") -> HttpStatusCode.OK to events.first()
        path == "/notifications" -> HttpStatusCode.OK to """{"notifications":[$notifications],"unread_count":3}"""
        path == "/notifications/unread" -> HttpStatusCode.OK to """{"unread_count":3}"""
        path == "/notifications/seen" -> HttpStatusCode.NoContent to ""
        path == "/conversations/unread" -> HttpStatusCode.OK to """{"unread_count":1}"""
        path == "/conversations" && method == HttpMethod.Get -> HttpStatusCode.OK to conversations
        path == "/conversations/c3" -> HttpStatusCode.OK to partyChat
        path == "/conversations/c3/messages" -> HttpStatusCode.OK to """{"messages":[
           {"id":"120","conversation_id":"c3","sender_id":"$ALEX","body":"Who's bringing speakers?","created_at":"${ago(1.minutes)}"},
           {"id":"119","conversation_id":"c3","sender_id":"$SAM","body":"Doors at 9, see you all there","created_at":"${ago(3.minutes)}"},
           {"id":"118","conversation_id":"c3","sender_id":"$ME","body":"Can't wait","created_at":"${ago(5.minutes)}"}],
           "has_more":false}"""
        path.endsWith("/messages") -> HttpStatusCode.OK to """{"messages":[$messages],"has_more":false}"""
        path.endsWith("/read") -> HttpStatusCode.NoContent to ""
        path == "/me/avatar" || path.endsWith("/cover") -> HttpStatusCode.Accepted to ""
        path == "/moderation/queue" -> HttpStatusCode.OK to """{"items":[
           {"target_type":"post","target_id":"p9","report_count":2,"reasons":["Spam","Spam"],
            "first_reported_at":"${ago(3.hours)}","preview":{"title":"Post by Alex Chen","body":"Cheap tickets, DM me",
            "image_url":null,"status":"visible","user_id":"$ALEX"}},
           {"target_type":"user","target_id":"$ALEX","report_count":1,"reasons":["Fake account"],
            "first_reported_at":"${ago(1.hours)}","preview":{"title":"Alex Chen","body":null,"image_url":null,
            "status":null,"user_id":"$ALEX"}}]}"""
        path == "/moderation/actions" -> HttpStatusCode.NoContent to ""
        path == "/feedback/mine" -> HttpStatusCode.OK to """{"items":[
           {"id":"f1","kind":"idea","body":"Let me filter parties by music","status":"shipped","helpful":true,
            "note":"Added this week, thank you!","created_at":"${ago(9.days)}"},
           {"id":"f2","kind":"problem","body":"The map was slow on my old phone","status":"planned","helpful":false,
            "note":null,"created_at":"${ago(3.days)}"},
           {"id":"f3","kind":"love","body":"Love the party chats","status":"received","helpful":false,
            "note":null,"created_at":"${ago(1.hours)}"}]}"""
        path == "/moderation/feedback" -> HttpStatusCode.OK to """{"items":[
           {"id":"f1","kind":"idea","body":"Let me filter parties by music","status":"received","helpful":false,"note":null,
            "screen":"feedback","platform":"android","app_version":"1.0","created_at":"${ago(2.hours)}",
            "sender":{"id":"$SAM","username":"sam","display_name":"Sam Rivera","avatar_url":"$SAM_AVATAR","founding_member":false}}]}"""
        path.startsWith("/moderation/feedback/") || path.endsWith("/founding") -> HttpStatusCode.NoContent to ""
        else -> HttpStatusCode.NotFound to """{"error":"request_failed","message":"Not in the demo"}"""
    }
}
