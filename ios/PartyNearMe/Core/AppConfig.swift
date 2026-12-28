import Foundation

/// Where the app talks to. Every value here is public: the publishable key is meant
/// to ship in apps, and row-level security in Postgres protects the data.
enum AppConfig {
    /// The PartyNearMe API on Render, without a trailing slash.
    static let apiBase = "https://partynearme-api.onrender.com"
    /// The Supabase project, for sign-in.
    static let supabaseBase = "https://vvkckzrhzgdrazhjitse.supabase.co"
    static let supabaseKey = "sb_publishable_lU8CqYjRgUy5kr9Y8QbBNQ_NiPtoCil"
    /// Crash reports go to the Sentry project partynearme-app (the DSN is public).
    static let sentryDSN = "https://7a9348ef5e13ce90b731507e7b463137@o4512272125394944.ingest.de.sentry.io/4512272236609616"

    /// Usage stats go to the PostHog EU project PartyNearMe. The project token is
    /// public and can only send events (docs/analytics.md, docs/deploy.md).
    static let posthogKey: String? = "phc_B4hyjqciBxdUAianpS5sdiwKvHqwccTDQpu6wLTdGcyw"
    static let posthogHost = "https://eu.i.posthog.com"

    /// Links starting with this open the app: browser sign-in coming back, shared parties and posts.
    static let appScheme = "partynearme"
    /// Where browser sign-in (Google, later Apple) returns to. Supabase allows it under Redirect URLs.
    static let authCallback = "partynearme://auth-callback"
    /// Where browser sign-in starts. iOS names this site when it asks "Meetbry Wants to Use … to
    /// Sign In", so it's ours rather than the supabase.co address; it passes straight on to
    /// Supabase's /authorize (web/functions/auth/start.js).
    static let signInStart = "https://meetbry.com/auth/start"
    /// The Google OAuth web client's public ID, for Google sign-in that names meetbry.com rather
    /// than the supabase.co address (GoogleSignIn.swift). Nil goes through Supabase's page.
    static let googleClientID: String? = "930264999975-u3o92d2kdmuvqbi5mp43ks25n38n08d8.apps.googleusercontent.com"
    /// The web page the password reset email leads to.
    static let resetPasswordPage = "\(apiBase)/reset-password"

    /// The web page a shared party opens; it links back into the app.
    static func partyLink(_ id: String) -> URL { URL(string: "\(apiBase)/e/\(id)")! }
    /// A party's own invite link, which its host can turn off or renew (docs/security.md); the id link when there is none.
    static func partyLink(_ event: Event) -> URL { event.shareToken.map(inviteLink) ?? partyLink(event.id) }
    static func inviteLink(_ token: String) -> URL { URL(string: "https://meetbry.com/i/\(token)")! }
    static let privacyURL = URL(string: "\(apiBase)/privacy")!
    static let termsURL = URL(string: "\(apiBase)/terms")!
}
