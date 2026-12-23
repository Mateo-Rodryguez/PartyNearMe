// The API's JSON, the same shapes as app/core/.../model/Models.kt and
// ios/PartyNearMe/Core. Timestamps stay ISO-8601 strings; screens format them.

export interface Person {
	id: string;
	username?: string | null;
	display_name?: string | null;
	avatar_url?: string | null;
}

export interface OwnProfile extends Person {
	bio?: string | null;
	relationship_status?: string | null;
	created_at: string;
	interest_ids: number[];
	is_moderator?: boolean;
	/** Has the founding member badge. */
	founding_member?: boolean;
}

export interface PublicProfile extends Person {
	bio?: string | null;
	relationship_status?: string | null;
	/** Has the founding member badge, given by hand to people who helped shape Meetbry early on. */
	founding_member?: boolean;
	/** Parties hosted plus parties said "going" to. */
	parties: number;
	followers: number;
	following: number;
	is_following: boolean;
	is_blocked?: boolean;
}

export interface ListedPerson extends Person {
	relationship_status?: string | null;
	is_following?: boolean;
}

export interface PeoplePage {
	users: ListedPerson[];
	next_cursor?: string | null;
}

export interface Interest {
	id: number;
	slug: string;
	name: string;
}

export interface Media {
	position: number;
	url?: string | null;
	/** Width in pixels ("150", "640", "1080") to address. */
	thumbnails: Record<string, string>;
	width?: number | null;
	height?: number | null;
	blurhash?: string | null;
}

export interface TaggedPerson {
	id: string;
	username?: string | null;
	display_name?: string | null;
}

export interface Post {
	id: string;
	author: Person;
	event_id?: string | null;
	event_title?: string | null;
	caption?: string | null;
	place_name?: string | null;
	lat?: number | null;
	lng?: number | null;
	status: string;
	like_count: number;
	comment_count: number;
	liked_by_me: boolean;
	saved_by_me: boolean;
	media: Media[];
	tags: TaggedPerson[];
	created_at: string;
}

export interface PostPage {
	posts: Post[];
	next_cursor?: string | null;
	/** Which ranked list this is (GET /feed), sent back with impressions so ranking can be measured. */
	serve_id?: string;
}

export type Rsvp = 'going' | 'interested' | 'requested';

export interface Event {
	id: string;
	organiser: Person;
	title: string;
	description?: string | null;
	starts_at: string;
	ends_at?: string | null;
	venue_name?: string | null;
	lat: number;
	lng: number;
	cover_url?: string | null;
	interest_id?: number | null;
	/** "published", "cancelled" or "draft". */
	status: string;
	going_count: number;
	interested_count: number;
	my_rsvp?: Rsvp | null;
	is_private?: boolean;
	/** You can't see the venue yet; lat and lng are only the rough area. */
	details_hidden?: boolean;
	requested_count?: number;
	ticket_url?: string | null;
	/** The share link token (meetbry.com/i/<token>); a private party's only reaches its host. Null when turned off. */
	share_token?: string | null;
	saved_by_me?: boolean;
	friends_going?: Person[];
	friends_going_count?: number;
	chat_id?: string | null;
	/** You've been checked in at the party (by the host, or your own "I'm here"). */
	checked_in_by_me?: boolean;
	created_at: string;
	distance_m?: number | null;
	/** Why For you recommends it, ready to show; only from GET /events/for-you. */
	reason?: Reason | null;
}

/** "Because you like Music", "2 people you follow are going"... written by the server. */
export interface Reason {
	kind: string;
	text: string;
}

/** Parties ranked by what this person likes (docs/recommendations.md). One page. */
export interface ForYouPage {
	events: Event[];
	serve_id: string;
}

/** Where an interaction happened, so For you can be compared with the plain lists. */
export type Surface = 'for_you_parties' | 'nearby' | 'feed' | 'profile' | 'saved' | 'search' | 'other';

/** Which list, and where in it, something was seen or opened. */
export interface Placement {
	surface: Surface;
	serve_id?: string | null;
	position?: number;
}

interface Outcomes {
	impressions: number;
	opens: number;
	rsvps: number;
	likes: number;
}

/** GET /moderation/recommendation-stats: what came of what people were shown. */
export interface RecommendationStats {
	by_day: (Outcomes & { day: string; surface: string; users: number })[];
	by_reason: (Outcomes & { reason: string })[];
	by_position: (Outcomes & { positions: string })[];
}

/** Visit counts (docs/analytics.md, "Visits"), for moderators. */
export interface VisitCount {
	platform: 'web' | 'android' | 'ios';
	visits: number;
	signed_in: number;
}

export interface VisitStats {
	total: number;
	since: string | null;
	by_platform: VisitCount[];
	by_day: (VisitCount & { day: string })[];
}

export interface EventPage {
	events: Event[];
	next_cursor?: string | null;
}

export interface Comment {
	id: string;
	post_id: string;
	author: Person;
	body: string;
	status?: string;
	can_delete?: boolean;
	created_at: string;
}

export interface CommentPage {
	comments: Comment[];
	next_cursor?: string | null;
}

export interface Interaction {
	kind: 'impression' | 'dwell' | 'open' | 'share' | 'not_interested';
	post_id?: string;
	event_id?: string;
	dwell_ms?: number;
	surface?: Surface;
	serve_id?: string;
	position?: number;
}

export interface UploadTicket {
	upload_id: string;
	upload_url: string;
	headers: Record<string, string>;
}

export interface NewPost {
	upload_ids: string[];
	caption?: string;
	event_id?: string;
	lat?: number;
	lng?: number;
	place_name?: string;
	tag_ids?: string[];
}

/** Settings kept on the server: who can message the user and which pushes they get. */
export interface AccountSettings {
	messages_from: 'everyone' | 'following';
	/** Who sees the parties you're going to: mutual follows (default), all followers, or nobody. */
	rsvps_visible_to?: 'mutual' | 'followers' | 'nobody';
	push_messages: boolean;
	push_rsvps: boolean;
	push_reminders: boolean;
	push_comments: boolean;
}

export interface Notification {
	id: string;
	/**
	 * "like", "comment", "tag", "follow", "rsvp", "request", "reminder",
	 * "feedback_shipped" (something they asked for is in the app; comment_text
	 * is what they wrote), "founding" (they got the badge) or "report_actioned" /
	 * "report_dismissed" (we reviewed something they reported); others are skipped.
	 */
	type: string;
	actor?: Person | null;
	comment_text?: string | null;
	post_id?: string | null;
	post_thumbnail_url?: string | null;
	event_id?: string | null;
	event_title?: string | null;
	event_cover_url?: string | null;
	created_at: string;
	unread?: boolean;
}

export interface NotificationPage {
	notifications: Notification[];
	unread_count: number;
}

export type ReportTarget = 'post' | 'event' | 'user' | 'message' | 'comment';

export interface Message {
	/** A growing number (as text): higher is newer. */
	id: string;
	conversation_id: string;
	sender_id: string;
	body: string;
	created_at: string;
	/** Set on a party invite: the party the message is about. */
	event_id?: string | null;
}

export interface ChatParty {
	id: string;
	title: string;
	cover_url?: string | null;
}

export interface Conversation {
	id: string;
	/** The other person in a one-to-one chat; null in a party's group chat. */
	other?: Person | null;
	party?: ChatParty | null;
	members?: Person[];
	/** People you blocked in this party chat: their messages stay hidden. */
	hidden_sender_ids?: string[];
	last_message?: Message | null;
	unread_count: number;
	last_message_at?: string | null;
}

export interface ConversationPage {
	conversations: Conversation[];
	next_cursor?: string | null;
}

export interface MessagePage {
	messages: Message[];
	has_more: boolean;
}

export interface NewEvent {
	title: string;
	description?: string;
	starts_at: string;
	ends_at?: string;
	venue_name?: string;
	interest_id?: number;
	is_private?: boolean;
	ticket_url?: string;
	lat: number;
	lng: number;
	publish?: boolean;
}

/** Changes to a party; empty strings clear description, venue and ticket link. */
export interface EventUpdate {
	title?: string;
	description?: string;
	starts_at?: string;
	ends_at?: string;
	venue_name?: string;
	interest_id?: number | null;
	is_private?: boolean;
	ticket_url?: string;
	lat?: number;
	lng?: number;
	status?: 'published' | 'cancelled';
}

export interface Guest extends Person {
	/** Ticked off at the door, or checked in themselves. */
	checked_in?: boolean;
}

export interface GuestList {
	requested: Person[];
	going: Guest[];
}

export type RsvpTiming = 'over_3_weeks' | '1_3_weeks' | '2_7_days' | '1_2_days' | 'last_day';
export type GuestSource = 'invite' | 'for_you' | 'nearby' | 'feed' | 'profile' | 'search' | 'saved' | 'other';

/** How a party did, for its host (docs/host-insights.md). Counts only. */
export interface Insights {
	tier: 'free' | 'pro';
	pro_included: boolean;
	started: boolean;
	summary: {
		seen_by: number;
		opened_by: number;
		saves: number;
		shares: number;
		link_opens: number;
		invites_sent: number;
		going: number;
		interested: number;
		requested: number;
		checked_in: number;
		/** 0 to 1; null before the party starts or with nobody going. */
		show_up_rate: number | null;
	};
	/** The deeper sections; null when the host's tier doesn't include them. */
	pro: {
		rsvp_timing: { bucket: RsvpTiming; going: number }[];
		arrivals: { at: string; count: number }[];
		peak_arrival: string | null;
		sources: { source: GuestSource; guests: number }[];
		repeat_guests: number;
		previous: {
			events: { id: string; title: string; starts_at: string; going: number; checked_in: number; opened_by: number }[];
			avg_going: number | null;
			avg_checked_in: number | null;
			avg_opened_by: number | null;
		};
	} | null;
}

/** What people can tell us; the same kinds as the apps (FeedbackKind). */
export type FeedbackKind = 'love' | 'problem' | 'idea' | 'nps' | 'heard_from' | 'leaving';

/** One reported thing in the moderators' queue (GET /moderation/queue). */
export interface ReportedItem {
	target_type: 'post' | 'event' | 'user' | 'message' | 'comment' | string;
	target_id: string;
	report_count: number;
	reasons: string[];
	first_reported_at: string;
	/** Null when it was deleted after being reported. */
	preview?: { title: string; body?: string | null; image_url?: string | null; status?: string | null; user_id?: string | null } | null;
}

export type FeedbackStatus = 'received' | 'planned' | 'shipped';

/** Something the user wrote in Send feedback, and what happened to it (GET /feedback/mine). */
export interface MyFeedback {
	id: string;
	kind: 'love' | 'problem' | 'idea';
	body: string;
	status: FeedbackStatus;
	status_changed_at?: string | null;
	/** We marked it as one of the most helpful messages. */
	helpful: boolean;
	/** A short reply from us. */
	note?: string | null;
	created_at: string;
}

/** A Send feedback message in the moderators' list (GET /moderation/feedback). */
export interface FeedbackItem extends MyFeedback {
	screen?: string | null;
	platform: string;
	app_version?: string | null;
	/** Null when the sender deleted their account. */
	sender?: (Person & { founding_member: boolean }) | null;
}

export type ModerationAction = 'remove' | 'restore' | 'dismiss' | 'remove_picture' | 'delete_account';

/** What a share link shows anyone, signed in or not: a flyer, never the guests; the place only for public parties. */
export interface InviteFlyer {
	title: string;
	description: string | null;
	starts_at: string;
	ends_at: string | null;
	status: 'published' | 'cancelled';
	is_private: boolean;
	cover_url: string | null;
	interest_id: number | null;
	ticket_url: string | null;
	host: { name: string; avatar_url: string | null };
	/** Rounded to about a kilometre. */
	area: { lat: number; lng: number };
	/** Where it is, for directions: public parties only. */
	place: { venue_name: string | null; lat: number; lng: number } | null;
	going_count: number;
}
