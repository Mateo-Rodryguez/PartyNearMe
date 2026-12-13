import CoreGraphics
import Foundation

// Mirrors the API's JSON (snake_case on the wire, see JSON.swift). Timestamps stay
// ISO-8601 strings; screens format them. More models arrive with each screen.

/// The signed-in user's own profile, from GET /me.
struct OwnProfile: Codable, Equatable, Identifiable {
    let id: String
    var username: String?
    var displayName: String?
    var bio: String?
    var avatarUrl: String?
    /// "taken", "talking" or "single"; nil shows no heart.
    var relationshipStatus: String?
    let createdAt: String
    var interestIds: [Int]?
    var isModerator: Bool?
    /// Has the founding member badge.
    var foundingMember: Bool?

    /// What to call them: their name, else their @username.
    var name: String { displayName ?? username.map { "@\($0)" } ?? t("You") }
}

/// What PATCH /me changes; fields left nil stay as they are.
struct ProfileUpdate: Encodable {
    var username: String?
    var displayName: String?
    var bio: String?
}

/// A kind of party people can be into, used by the feed, Nearby filters and party kinds.
struct Interest: Codable, Equatable, Identifiable, Hashable {
    let id: Int
    let slug: String
    let name: String
}

/// Someone shown next to their content: post authors, commenters.
struct Person: Codable, Equatable, Hashable, Identifiable {
    let id: String
    var username: String?
    var displayName: String?
    /// Small profile picture, once one is set and checked.
    var avatarUrl: String?

    var name: String { displayName ?? username.map { "@\($0)" } ?? t("Someone") }
}

/// Someone in a list: search results, followers, following, blocked accounts.
struct ListedPerson: Codable, Equatable, Hashable, Identifiable {
    let id: String
    var username: String?
    var displayName: String?
    var avatarUrl: String?
    var relationshipStatus: String?
    var isFollowing: Bool?

    var name: String { displayName ?? username.map { "@\($0)" } ?? t("Someone") }
}

struct PeoplePage: Decodable {
    let users: [ListedPerson]
    let nextCursor: String?
}

/// Someone's profile as others see it, with their counts.
struct PublicProfile: Codable, Equatable, Identifiable {
    let id: String
    var username: String?
    var displayName: String?
    var bio: String?
    var avatarUrl: String?
    var relationshipStatus: String?
    /// Has the founding member badge, given by hand to people who helped shape Meetbry early on.
    var foundingMember: Bool?
    /// Parties hosted plus parties said "going" to.
    var parties: Int?
    var followers: Int
    var following: Int
    var isFollowing: Bool
    var isBlocked: Bool?
}

/// One photo of a post, with smaller copies the server made.
struct Media: Codable, Equatable, Hashable {
    let position: Int
    var url: String?
    /// Width in pixels ("150", "640", "1080") to address.
    var thumbnails: [String: String]?
    var width: Int?
    var height: Int?
    var blurhash: String?

    /// The smallest copy at least `minWidth` pixels wide, falling back to the full image.
    func url(minWidth: Int) -> URL? {
        let sized = (thumbnails ?? [:])
            .compactMap { key, value in Int(key).map { ($0, value) } }
            .sorted { $0.0 < $1.0 }
            .first { $0.0 >= minWidth }?.1
        return (sized ?? url).flatMap(URL.init(string:))
    }

    /// Width over height, kept within Instagram's range: 4:5 portrait to 1.91:1 landscape.
    var aspectRatio: CGFloat {
        guard let width, let height, height > 0 else { return 1 }
        return min(max(CGFloat(width) / CGFloat(height), 0.8), 1.91)
    }
}

/// Someone tagged in a post's photos.
struct TaggedPerson: Codable, Equatable, Hashable, Identifiable {
    let id: String
    var username: String?
    var displayName: String?

    var name: String { displayName ?? username.map { "@\($0)" } ?? t("Someone") }

    /// The same person as a picker row, so a post's tags can start a picker.
    var listed: ListedPerson { ListedPerson(id: id, username: username, displayName: displayName) }
}

struct Post: Codable, Equatable, Identifiable {
    let id: String
    let author: Person
    var eventId: String?
    var eventTitle: String?
    var caption: String?
    var placeName: String?
    var lat: Double?
    var lng: Double?
    /// "visible" once the photo is checked; "pending" before.
    var status: String
    var likeCount: Int
    var commentCount: Int
    var likedByMe: Bool
    var savedByMe: Bool
    var media: [Media]
    var tags: [TaggedPerson]
    let createdAt: String

    var isVisible: Bool { status == "visible" }

    init(id: String, author: Person, eventId: String? = nil, eventTitle: String? = nil, caption: String? = nil,
         placeName: String? = nil, lat: Double? = nil, lng: Double? = nil, status: String = "visible", likeCount: Int = 0,
         commentCount: Int = 0, likedByMe: Bool = false, savedByMe: Bool = false, media: [Media] = [],
         tags: [TaggedPerson] = [], createdAt: String) {
        self.id = id
        self.author = author
        self.eventId = eventId
        self.eventTitle = eventTitle
        self.caption = caption
        self.placeName = placeName
        self.lat = lat
        self.lng = lng
        self.status = status
        self.likeCount = likeCount
        self.commentCount = commentCount
        self.likedByMe = likedByMe
        self.savedByMe = savedByMe
        self.media = media
        self.tags = tags
        self.createdAt = createdAt
    }

    /// Fields newer servers added are optional on the wire, so older answers still decode.
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        author = try c.decode(Person.self, forKey: .author)
        eventId = try c.decodeIfPresent(String.self, forKey: .eventId)
        eventTitle = try c.decodeIfPresent(String.self, forKey: .eventTitle)
        caption = try c.decodeIfPresent(String.self, forKey: .caption)
        placeName = try c.decodeIfPresent(String.self, forKey: .placeName)
        lat = try c.decodeIfPresent(Double.self, forKey: .lat)
        lng = try c.decodeIfPresent(Double.self, forKey: .lng)
        status = try c.decode(String.self, forKey: .status)
        likeCount = try c.decode(Int.self, forKey: .likeCount)
        commentCount = try c.decodeIfPresent(Int.self, forKey: .commentCount) ?? 0
        likedByMe = try c.decode(Bool.self, forKey: .likedByMe)
        savedByMe = try c.decodeIfPresent(Bool.self, forKey: .savedByMe) ?? false
        media = try c.decodeIfPresent([Media].self, forKey: .media) ?? []
        tags = try c.decodeIfPresent([TaggedPerson].self, forKey: .tags) ?? []
        createdAt = try c.decode(String.self, forKey: .createdAt)
    }

    /// Puts a like (or unlike) on screen at once, before the server answers.
    mutating func setLiked(_ liked: Bool) {
        guard liked != likedByMe else { return }
        likedByMe = liked
        likeCount = max(0, likeCount + (liked ? 1 : -1))
    }
}

struct PostPage: Decodable {
    let posts: [Post]
    let nextCursor: String?
    /// Which ranked list this is (GET /feed), sent back with impressions so ranking can be measured.
    var serveId: String?
}

/// A comment under a post.
struct Comment: Codable, Equatable, Identifiable {
    let id: String
    let postId: String
    let author: Person
    let body: String
    /// "hidden" only reaches the comment's author, after moderation took it down.
    var status: String?
    /// The author, or the post's author, may delete it.
    var canDelete: Bool?
    let createdAt: String
}

struct CommentPage: Decodable {
    let comments: [Comment]
    let nextCursor: String?
}

/// Where to send a photo: a signed URL straight to storage, so the API never sees the bytes.
struct UploadTicket: Decodable {
    let uploadId: String
    let uploadUrl: String
    let headers: [String: String]
}

struct NewPost: Encodable {
    var uploadIds: [String]
    var caption: String?
    var eventId: String?
    var lat: Double?
    var lng: Double?
    var placeName: String?
    /// People tagged in the photos; nil leaves the key out.
    var tagIds: [String]?
}

/// What the user saw or did, reported in batches for ranking.
struct Interaction: Codable, Equatable {
    let kind: String
    var postId: String?
    var eventId: String?
    var dwellMs: Int?
    /// Where it happened: for_you_parties, nearby, feed, profile, saved, search or other.
    var surface: String?
    /// The ranked list it was in, from GET /feed or GET /events/for-you.
    var serveId: String?
    /// Its place in that list, from 0.
    var position: Int?
}

/// What gets reported: the server's names for each kind of thing.
enum ReportTarget: String {
    case post, event, user, message, comment
}

/// A party.
struct Event: Codable, Equatable, Identifiable {
    let id: String
    let organiser: Person
    var title: String
    var description: String?
    var startsAt: String
    var endsAt: String?
    var venueName: String?
    var lat: Double
    var lng: Double
    var coverUrl: String?
    /// The kind of party, one of the interests; nil when the host didn't pick one.
    var interestId: Int?
    /// "published" or "cancelled".
    var status: String
    var goingCount: Int
    var interestedCount: Int
    /// "going", "interested", or "requested" while a private party's host hasn't answered.
    var myRsvp: String?
    /// Off Nearby; the venue shows only to the host and approved guests.
    var isPrivate: Bool
    /// You can't see the venue yet; lat and lng are only the rough area.
    var detailsHidden: Bool
    /// Requests waiting for your answer, on your own private party.
    var requestedCount: Int
    var ticketUrl: String?
    var savedByMe: Bool
    /// Up to three people the user follows who are going.
    var friendsGoing: [Person]
    var friendsGoingCount: Int
    /// The party's group chat, when you're in it (the host and people going).
    var chatId: String?
    /// You've been checked in at the party (by the host, or your own "I'm here").
    var checkedInByMe: Bool = false
    /// The party's invite link token (meetbry.com/i/<token>); only the host sees a private party's.
    var shareToken: String?
    let createdAt: String
    var distanceM: Int?
    /// Why For you recommends it, ready to show; only from GET /events/for-you.
    var reason: Reason? = nil

    var isPublished: Bool { status == "published" }
    var isCancelled: Bool { status == "cancelled" }

    init(id: String, organiser: Person, title: String, description: String? = nil, startsAt: String, endsAt: String? = nil,
         venueName: String? = nil, lat: Double, lng: Double, coverUrl: String? = nil, interestId: Int? = nil,
         status: String = "published", goingCount: Int = 0, interestedCount: Int = 0, myRsvp: String? = nil,
         isPrivate: Bool = false, detailsHidden: Bool = false, requestedCount: Int = 0, ticketUrl: String? = nil,
         savedByMe: Bool = false, friendsGoing: [Person] = [], friendsGoingCount: Int = 0, chatId: String? = nil,
         createdAt: String, distanceM: Int? = nil) {
        self.id = id
        self.organiser = organiser
        self.title = title
        self.description = description
        self.startsAt = startsAt
        self.endsAt = endsAt
        self.venueName = venueName
        self.lat = lat
        self.lng = lng
        self.coverUrl = coverUrl
        self.interestId = interestId
        self.status = status
        self.goingCount = goingCount
        self.interestedCount = interestedCount
        self.myRsvp = myRsvp
        self.isPrivate = isPrivate
        self.detailsHidden = detailsHidden
        self.requestedCount = requestedCount
        self.ticketUrl = ticketUrl
        self.savedByMe = savedByMe
        self.friendsGoing = friendsGoing
        self.friendsGoingCount = friendsGoingCount
        self.chatId = chatId
        self.createdAt = createdAt
        self.distanceM = distanceM
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        organiser = try c.decode(Person.self, forKey: .organiser)
        title = try c.decode(String.self, forKey: .title)
        description = try c.decodeIfPresent(String.self, forKey: .description)
        startsAt = try c.decode(String.self, forKey: .startsAt)
        endsAt = try c.decodeIfPresent(String.self, forKey: .endsAt)
        venueName = try c.decodeIfPresent(String.self, forKey: .venueName)
        lat = try c.decode(Double.self, forKey: .lat)
        lng = try c.decode(Double.self, forKey: .lng)
        coverUrl = try c.decodeIfPresent(String.self, forKey: .coverUrl)
        interestId = try c.decodeIfPresent(Int.self, forKey: .interestId)
        status = try c.decode(String.self, forKey: .status)
        goingCount = try c.decode(Int.self, forKey: .goingCount)
        interestedCount = try c.decode(Int.self, forKey: .interestedCount)
        myRsvp = try c.decodeIfPresent(String.self, forKey: .myRsvp)
        isPrivate = try c.decodeIfPresent(Bool.self, forKey: .isPrivate) ?? false
        detailsHidden = try c.decodeIfPresent(Bool.self, forKey: .detailsHidden) ?? false
        requestedCount = try c.decodeIfPresent(Int.self, forKey: .requestedCount) ?? 0
        ticketUrl = try c.decodeIfPresent(String.self, forKey: .ticketUrl)
        savedByMe = try c.decodeIfPresent(Bool.self, forKey: .savedByMe) ?? false
        friendsGoing = try c.decodeIfPresent([Person].self, forKey: .friendsGoing) ?? []
        friendsGoingCount = try c.decodeIfPresent(Int.self, forKey: .friendsGoingCount) ?? 0
        chatId = try c.decodeIfPresent(String.self, forKey: .chatId)
        checkedInByMe = try c.decodeIfPresent(Bool.self, forKey: .checkedInByMe) ?? false
        shareToken = try c.decodeIfPresent(String.self, forKey: .shareToken)
        createdAt = try c.decode(String.self, forKey: .createdAt)
        distanceM = try c.decodeIfPresent(Int.self, forKey: .distanceM)
    }
}

/// A party's invite link after the host renewed it or turned it off.
struct ShareLinkState: Decodable {
    let shareToken: String?
}

/// "Because you like Music", "2 people you follow are going"... written by the server.
struct Reason: Codable, Equatable {
    let kind: String
    let text: String
}

/// Parties ranked by what this person likes (docs/recommendations.md). One page.
struct ForYouPage: Decodable {
    let events: [Event]
    let serveId: String
}

struct EventPage: Decodable {
    let events: [Event]
    let nextCursor: String?
}

struct EventList: Decodable {
    let events: [Event]
}

struct NewEvent: Encodable {
    var title: String
    var description: String?
    var startsAt: String
    var endsAt: String?
    var venueName: String?
    var interestId: Int?
    var isPrivate: Bool
    var ticketUrl: String?
    var lat: Double
    var lng: Double
    var publish = true
}

/// Changes to a party. Only fields that are set are sent; `description`, `venueName`
/// and `ticketUrl` are cleared by sending an empty string.
struct EventUpdate: Encodable {
    var title: String?
    var description: String?
    var startsAt: String?
    var endsAt: String?
    var venueName: String?
    var interestId: Int?
    var isPrivate: Bool?
    var ticketUrl: String?
    var lat: Double?
    var lng: Double?
    /// "published" or "cancelled".
    var status: String?
}

/// A party's guest list, for its host.
struct GuestList: Decodable, Equatable {
    var requested: [Person]
    var going: [Guest]
}

/// Someone going, with whether they've arrived.
struct Guest: Decodable, Equatable, Identifiable {
    let id: String
    var username: String?
    var displayName: String?
    var avatarUrl: String?
    /// Ticked off at the door, or checked in themselves.
    var checkedIn: Bool

    init(_ person: Person, checkedIn: Bool = false) {
        id = person.id
        username = person.username
        displayName = person.displayName
        avatarUrl = person.avatarUrl
        self.checkedIn = checkedIn
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        username = try c.decodeIfPresent(String.self, forKey: .username)
        displayName = try c.decodeIfPresent(String.self, forKey: .displayName)
        avatarUrl = try c.decodeIfPresent(String.self, forKey: .avatarUrl)
        checkedIn = try c.decodeIfPresent(Bool.self, forKey: .checkedIn) ?? false
    }

    private enum CodingKeys: String, CodingKey { case id, username, displayName, avatarUrl, checkedIn }

    var person: Person { Person(id: id, username: username, displayName: displayName, avatarUrl: avatarUrl) }
    var name: String { person.name }
}

// MARK: Insights

/// How a party did, for its host (docs/host-insights.md). Counts only.
struct Insights: Decodable, Equatable {
    /// "free" or "pro". Everyone is free for now.
    var tier: String
    var proIncluded: Bool
    /// The party has started, so show-up numbers mean something.
    var started: Bool
    var summary: InsightsSummary
    /// The deeper sections; nil when the host's tier doesn't include them.
    var pro: ProInsights?
}

struct InsightsSummary: Decodable, Equatable {
    var seenBy: Int
    var openedBy: Int
    var saves: Int
    var shares: Int
    var linkOpens: Int
    var invitesSent: Int
    var going: Int
    var interested: Int
    var requested: Int
    var checkedIn: Int
    /// 0 to 1; nil before the party starts or with nobody going.
    var showUpRate: Double?
}

struct ProInsights: Decodable, Equatable {
    struct Timing: Decodable, Equatable { var bucket: String; var going: Int }
    struct Arrivals: Decodable, Equatable { var at: String; var count: Int }
    struct Source: Decodable, Equatable { var source: String; var guests: Int }
    struct Previous: Decodable, Equatable {
        var events: [PreviousParty]
        var avgGoing: Double?
        var avgCheckedIn: Double?
        var avgOpenedBy: Double?
    }
    struct PreviousParty: Decodable, Equatable, Identifiable {
        let id: String
        var title: String
        var startsAt: String
        var going: Int
        var checkedIn: Int
        var openedBy: Int
    }

    var rsvpTiming: [Timing]
    /// Check-ins per half hour.
    var arrivals: [Arrivals]
    var peakArrival: String?
    var sources: [Source]
    var repeatGuests: Int
    var previous: Previous
}

/// Words and rules for party insights, the same on every platform (docs/host-insights.md).
enum InsightsText {
    static func timing(_ bucket: String) -> String {
        switch bucket {
        case "over_3_weeks": return t("3+ weeks before")
        case "1_3_weeks": return t("1–3 weeks before")
        case "2_7_days": return t("2–7 days before")
        case "1_2_days": return t("The day before")
        case "last_day": return t("On the day")
        default: return bucket
        }
    }

    static func source(_ source: String) -> String {
        switch source {
        case "invite": return t("Invited in chat")
        case "for_you": return tc("insights", "For you")
        case "nearby": return t("Parties near them")
        case "feed": return t("Home feed")
        case "profile": return t("Your profile")
        case "search": return tc("insights", "Search")
        case "saved": return t("Their saved parties")
        default: return t("Link or elsewhere")
        }
    }

    /// "78%".
    static func percent(_ rate: Double) -> String { t("{n}%", ["n": Int((rate * 100).rounded())]) }

    /// "+5 on your average", "2 below your average", or "Same as your average"; nil with nothing to compare.
    static func versusAverage(_ value: Int, _ average: Double?) -> String? {
        guard let average else { return nil }
        let diff = Double(value) - average
        if abs(diff) < 0.5 { return t("Same as your average") }
        let n = Int(abs(diff).rounded())
        return diff > 0 ? t("+{n} on your average", ["n": n]) : t("{n} below your average", ["n": n])
    }

    /// Whether to offer "I'm here": going, not yet checked in, and the party is on. The server checks the distance.
    static func canCheckIn(_ event: Event, myId: String?, now: Date = Date()) -> Bool {
        guard event.isPublished, event.myRsvp == "going", !event.checkedInByMe, event.organiser.id != myId,
              let start = Formatting.date(event.startsAt) else { return false }
        let end = event.endsAt.flatMap(Formatting.date) ?? start.addingTimeInterval(8 * 3600)
        return now >= start.addingTimeInterval(-30 * 60) && now <= end
    }
}

/// Where the guest is, for "I'm here".
struct CheckInBody: Encodable {
    let lat: Double
    let lng: Double
    /// How far off the fix may be, in metres, so approximate location gets room.
    let accuracy: Double?
}

// MARK: Chat

/// One chat message. Ids grow over time, so they also give the order.
struct ChatMessage: Codable, Equatable, Identifiable {
    let id: String
    let conversationId: String
    let senderId: String
    let body: String
    let createdAt: String
    /// Set on a party invite: the party the message is about.
    var eventId: String?

    /// The id as a number, for ordering; ids are Postgres bigints sent as text.
    var order: Int64 { Int64(id) ?? 0 }
}

/// The party a group chat belongs to.
struct ChatParty: Codable, Equatable, Hashable {
    let id: String
    let title: String
    var coverUrl: String?
}

struct Conversation: Codable, Equatable, Identifiable {
    let id: String
    /// The other person in a one-to-one chat; nil in a party's group chat.
    var other: Person?
    /// Set for a party's group chat.
    var party: ChatParty?
    /// Everyone in a party chat, for names on messages; empty in one-to-one chats.
    var members: [Person]
    /// People you blocked in this party chat: their messages stay hidden.
    var hiddenSenderIds: [String]
    var lastMessage: ChatMessage?
    var unreadCount: Int
    var lastMessageAt: String?

    var title: String { party?.title ?? other?.name ?? t("Deleted account") }

    init(id: String, other: Person? = nil, party: ChatParty? = nil, members: [Person] = [], hiddenSenderIds: [String] = [],
         lastMessage: ChatMessage? = nil, unreadCount: Int = 0, lastMessageAt: String? = nil) {
        self.id = id
        self.other = other
        self.party = party
        self.members = members
        self.hiddenSenderIds = hiddenSenderIds
        self.lastMessage = lastMessage
        self.unreadCount = unreadCount
        self.lastMessageAt = lastMessageAt
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        other = try c.decodeIfPresent(Person.self, forKey: .other)
        party = try c.decodeIfPresent(ChatParty.self, forKey: .party)
        members = try c.decodeIfPresent([Person].self, forKey: .members) ?? []
        hiddenSenderIds = try c.decodeIfPresent([String].self, forKey: .hiddenSenderIds) ?? []
        lastMessage = try c.decodeIfPresent(ChatMessage.self, forKey: .lastMessage)
        unreadCount = try c.decodeIfPresent(Int.self, forKey: .unreadCount) ?? 0
        lastMessageAt = try c.decodeIfPresent(String.self, forKey: .lastMessageAt)
    }
}

struct ConversationPage: Decodable {
    let conversations: [Conversation]
    let nextCursor: String?
}

struct MessagePage: Decodable {
    let messages: [ChatMessage]
    let hasMore: Bool
}

/// How a batch of party invites went: people who can't be messaged are skipped.
struct InviteResult: Decodable, Equatable {
    let sent: Int
    let skipped: Int
}

// MARK: Notifications

/// Something that happened to the user: a like, a comment, a tag, a new follower,
/// an RSVP, a request to join, or a party reminder.
struct AppNotification: Codable, Equatable, Identifiable {
    /// The kinds this version of the app knows how to show; others are skipped.
    static let known: Set<String> = ["like", "comment", "tag", "follow", "rsvp", "request", "reminder",
                                     "feedback_shipped", "founding", "report_actioned", "report_dismissed"]
    /// Notes from us rather than from another person: "You asked, we built it"
    /// (commentText is what they wrote), the founding member badge, and the
    /// outcome of a report they made.
    static let fromUs: Set<String> = ["feedback_shipped", "founding", "report_actioned", "report_dismissed"]

    let id: String
    let type: String
    var actor: Person?
    /// What they wrote, for comments.
    var commentText: String?
    var postId: String?
    var postThumbnailUrl: String?
    var eventId: String?
    var eventTitle: String?
    var eventCoverUrl: String?
    let createdAt: String
    var unread = false

    init(id: String, type: String, actor: Person? = nil, commentText: String? = nil, postId: String? = nil,
         postThumbnailUrl: String? = nil, eventId: String? = nil, eventTitle: String? = nil, eventCoverUrl: String? = nil,
         createdAt: String, unread: Bool = false) {
        self.id = id
        self.type = type
        self.actor = actor
        self.commentText = commentText
        self.postId = postId
        self.postThumbnailUrl = postThumbnailUrl
        self.eventId = eventId
        self.eventTitle = eventTitle
        self.eventCoverUrl = eventCoverUrl
        self.createdAt = createdAt
        self.unread = unread
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        type = try c.decode(String.self, forKey: .type)
        actor = try c.decodeIfPresent(Person.self, forKey: .actor)
        commentText = try c.decodeIfPresent(String.self, forKey: .commentText)
        postId = try c.decodeIfPresent(String.self, forKey: .postId)
        postThumbnailUrl = try c.decodeIfPresent(String.self, forKey: .postThumbnailUrl)
        eventId = try c.decodeIfPresent(String.self, forKey: .eventId)
        eventTitle = try c.decodeIfPresent(String.self, forKey: .eventTitle)
        eventCoverUrl = try c.decodeIfPresent(String.self, forKey: .eventCoverUrl)
        createdAt = try c.decode(String.self, forKey: .createdAt)
        unread = try c.decodeIfPresent(Bool.self, forKey: .unread) ?? false
    }
}

struct NotificationPage: Decodable {
    let notifications: [AppNotification]
    let unreadCount: Int

    init(notifications: [AppNotification], unreadCount: Int) {
        self.notifications = notifications
        self.unreadCount = unreadCount
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        notifications = try c.decode([AppNotification].self, forKey: .notifications)
        unreadCount = try c.decodeIfPresent(Int.self, forKey: .unreadCount) ?? 0
    }

    private enum CodingKeys: String, CodingKey { case notifications, unreadCount }
}

// MARK: Settings and safety

/// Account settings kept on the server, so they apply on every phone.
struct AccountSettings: Codable, Equatable {
    /// "everyone" or "following".
    var messagesFrom = "everyone"
    /// Who sees the parties you're going to: "mutual" (friends), "followers" or "nobody".
    var rsvpsVisibleTo = "mutual"
    var pushMessages = true
    var pushRsvps = true
    var pushReminders = true
    var pushComments = true

    init() {}

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        messagesFrom = try c.decodeIfPresent(String.self, forKey: .messagesFrom) ?? "everyone"
        rsvpsVisibleTo = try c.decodeIfPresent(String.self, forKey: .rsvpsVisibleTo) ?? "mutual"
        pushMessages = try c.decodeIfPresent(Bool.self, forKey: .pushMessages) ?? true
        pushRsvps = try c.decodeIfPresent(Bool.self, forKey: .pushRsvps) ?? true
        pushReminders = try c.decodeIfPresent(Bool.self, forKey: .pushReminders) ?? true
        pushComments = try c.decodeIfPresent(Bool.self, forKey: .pushComments) ?? true
    }
}

/// Something the user wrote in Send feedback, and what happened to it (GET /feedback/mine).
struct MyFeedback: Decodable, Equatable, Identifiable {
    let id: String
    /// love, problem or idea.
    let kind: String
    let body: String
    /// received, planned or shipped.
    var status: String
    /// We marked it as one of the most helpful messages.
    var helpful: Bool
    /// A short reply from us.
    var note: String?
    let createdAt: String
}

struct MyFeedbackPage: Decodable { let items: [MyFeedback] }

/// A Send feedback message in the moderators' list (GET /moderation/feedback).
struct FeedbackItem: Decodable, Equatable, Identifiable {
    let id: String
    let kind: String
    let body: String
    var status: String
    var helpful: Bool
    var note: String?
    var screen: String?
    var platform: String?
    var appVersion: String?
    let createdAt: String
    /// Nil when the sender deleted their account.
    var sender: FeedbackSender?
}

struct FeedbackSender: Decodable, Equatable {
    let id: String
    var username: String?
    var displayName: String?
    var avatarUrl: String?
    var foundingMember: Bool

    var name: String { displayName ?? username.map { "@\($0)" } ?? "Someone" }
}

struct FeedbackItemPage: Decodable { let items: [FeedbackItem] }

/// What a moderator changes about a feedback message (PATCH /moderation/feedback/:id).
/// Only the fields set are sent; clearNote sends note: null to remove the reply.
struct FeedbackUpdate: Encodable {
    var status: String?
    var helpful: Bool?
    var note: String?
    var clearNote = false
    var giveFounding = false

    func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: Keys.self)
        try c.encodeIfPresent(status, forKey: .status)
        try c.encodeIfPresent(helpful, forKey: .helpful)
        if clearNote { try c.encodeNil(forKey: .note) } else { try c.encodeIfPresent(note, forKey: .note) }
        if giveFounding { try c.encode(true, forKey: .giveFounding) }
    }

    private enum Keys: String, CodingKey { case status, helpful, note, giveFounding }
}

/// Something people reported, with all its open reports, for moderators.
struct ReportedItem: Decodable, Equatable, Identifiable {
    let targetType: String
    let targetId: String
    let reportCount: Int
    var reasons: [String]
    let firstReportedAt: String
    /// Nil when it was deleted after being reported.
    var preview: ReportedPreview?

    var id: String { "\(targetType):\(targetId)" }

    init(targetType: String, targetId: String, reportCount: Int, reasons: [String] = [], firstReportedAt: String,
         preview: ReportedPreview? = nil) {
        self.targetType = targetType
        self.targetId = targetId
        self.reportCount = reportCount
        self.reasons = reasons
        self.firstReportedAt = firstReportedAt
        self.preview = preview
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        targetType = try c.decode(String.self, forKey: .targetType)
        targetId = try c.decode(String.self, forKey: .targetId)
        reportCount = try c.decode(Int.self, forKey: .reportCount)
        reasons = try c.decodeIfPresent([String].self, forKey: .reasons) ?? []
        firstReportedAt = try c.decode(String.self, forKey: .firstReportedAt)
        preview = try c.decodeIfPresent(ReportedPreview.self, forKey: .preview)
    }

    private enum CodingKeys: String, CodingKey { case targetType, targetId, reportCount, reasons, firstReportedAt, preview }
}

struct ReportedPreview: Decodable, Equatable {
    let title: String
    var body: String?
    var imageUrl: String?
    var status: String?
    var userId: String?
}

/// What a moderator does with a reported thing; it closes its reports.
enum ModerationAction: String {
    case remove, restore, dismiss
    case removePicture = "remove_picture"
    case deleteAccount = "delete_account"
}

/// Something the user told us: what they love, a problem, an idea, a recommend
/// score, how they found us, or why they left (docs/analytics.md).
struct Feedback: Encodable, Equatable {
    enum Kind: String, Encodable {
        case love, problem, idea
        case recommend = "nps"
        case heardFrom = "heard_from"
        case leaving
    }

    let kind: Kind
    var score: Int?
    var body: String?
    /// The screen it was sent from.
    var screen: String?
    var platform = "ios"
    var appVersion: String?
}
