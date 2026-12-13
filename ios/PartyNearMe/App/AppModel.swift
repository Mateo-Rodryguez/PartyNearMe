import Foundation
import Observation
import UIKit
import UserNotifications

/// Wires the app's pieces together once, and is handed to every screen through the
/// SwiftUI environment. Screens talk to the server through `api` only, so the
/// screenshot demo can swap in sample data.
@MainActor
@Observable
final class AppModel {
    let sessions: SessionManager
    let api: any PartyAPI
    let location: any LocationProvider
    /// New chat messages as they arrive.
    let live: any LiveMessages
    /// Usage stats: what gets used, skipped and struggled with (docs/analytics.md).
    let analytics: Analytics
    /// All-time visit counts (docs/analytics.md, "Visits"); nil in the demo and tests, which aren't visits.
    let visits: Visits?
    /// Home's last first page, shown while the fresh one loads; nil in the demo.
    let feedCache: FeedCache?
    /// Set when it's time to ask "would you recommend Meetbry?" at the top of Home.
    var askRecommend = false
    /// The first-run walkthrough, which Settings can start again.
    let walkthrough = Walkthrough()
    /// Chats with unread messages, for the Messages tab's badge.
    var unreadChats = 0
    /// New notifications, for the bell on Home.
    var unreadNotifications = 0
    private let auth: AuthClient
    /// Debug builds only: the sample-data screen CI asked for, if any.
    let demoScreen: String?

    /// This phone's push token once it is registered, so signing out can remove it.
    @ObservationIgnored var pushToken: String?

    /// What the user saw and did in the feed, sent in batches for ranking.
    @ObservationIgnored private(set) lazy var interactions = InteractionLog { [api] events in
        try await api.logInteractions(events)
    }

    /// A short note at the bottom of the screen, such as "Post deleted".
    private(set) var toast: Toast?

    struct Toast: Equatable {
        let id = UUID()
        let text: String
    }

    /// The signed-in user's id; empty when signed out.
    var myId: String { sessions.session?.userId ?? "" }

    /// Shows a short note for a few seconds.
    func show(_ text: String) {
        let toast = Toast(text: text)
        self.toast = toast
        Task {
            try? await Task.sleep(for: .seconds(3))
            if self.toast == toast { self.toast = nil }
        }
    }

    init(sessions: SessionManager, api: any PartyAPI, location: any LocationProvider, live: any LiveMessages,
         analytics: Analytics = .off, visits: Visits? = nil, feedCache: FeedCache? = nil, auth: AuthClient = AuthClient(),
         demoScreen: String? = nil) {
        self.sessions = sessions
        self.api = api
        self.location = location
        self.live = live
        self.analytics = analytics
        self.visits = visits
        self.feedCache = feedCache
        self.auth = auth
        self.demoScreen = demoScreen
    }

    /// The real app: the session in the Keychain, the live API.
    static func live() -> AppModel {
        let sessions = SessionManager(store: KeychainSessionStore())
        let analytics = Analytics(key: AppConfig.posthogKey, enabled: { AppPrefs.shared.shareUsage })
        let api = APIClient(sessions: sessions)
        api.onResult = { method, path, status in analytics.apiResult(method: method, path: path, status: status) }
        // Simulators are CI runs and development, not people visiting.
        #if targetEnvironment(simulator)
        let visits: Visits? = nil
        #else
        let visits: Visits? = Visits(signedIn: { sessions.session != nil })
        #endif
        return AppModel(sessions: sessions, api: api, location: DeviceLocation(), live: Realtime(sessions: sessions),
                        analytics: analytics, visits: visits, feedCache: FeedCache())
    }

    /// The sign-in providers switched on in Supabase. Empty when offline.
    func providers() async -> Set<String> {
        if demoScreen != nil { return ["apple", "google"] }
        return (try? await auth.providers()) ?? []
    }

    /// Emails a link to choose a new password; the link opens a page on our server.
    func sendPasswordReset(email: String) async throws {
        try await auth.recover(email: email, redirectTo: AppConfig.resetPasswordPage)
    }

    /// Asks to show notifications, once the account is set up (like Android), and
    /// registers this phone with the server when allowed. iOS only shows the question
    /// the first time; later calls just re-register, which keeps a rotated token current.
    func enablePush() async {
        guard demoScreen == nil else { return }
        PushDelegate.shared?.onToken = { [weak self] token in
            Task { await self?.registerPush(token: token) }
        }
        let center = UNUserNotificationCenter.current()
        let before = await center.notificationSettings().authorizationStatus
        let allowed: Bool
        if before == .notDetermined {
            allowed = (try? await center.requestAuthorization(options: [.alert, .badge, .sound])) ?? false
            analytics.capture("push_permission", ["granted": allowed])
        } else {
            allowed = before == .authorized || before == .provisional || before == .ephemeral
        }
        if allowed { UIApplication.shared.registerForRemoteNotifications() }
    }

    private func registerPush(token: String) async {
        guard sessions.session != nil else { return }
        do {
            try await api.registerDevice(token: token, platform: "ios")
            pushToken = token
        } catch {
            // Tried again on the next launch.
        }
    }

    /// Fetches the badge counts: unread chats and new notifications. Keeps the old ones when offline.
    func refreshBadges() async {
        if let chats = try? await api.unreadChats() { unreadChats = chats }
        if let notifications = try? await api.unreadNotifications() { unreadNotifications = notifications }
    }

    /// Signs out, first stopping this phone getting the user's notifications.
    func signOut() async {
        if let token = pushToken {
            // Best effort: signing out must work offline too.
            try? await api.unregisterDevice(token: token)
        }
        pushToken = nil
        feedCache?.clear()
        interactions.flush()
        analytics.capture("signed_out")
        await analytics.flush()
        analytics.reset()
        await sessions.signOut()
    }

    /// Deletes the account, first sending the reason for leaving if one was given.
    func deleteAccount(reason: String) async throws {
        if !reason.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            try? await sendFeedback(.leaving, body: reason)
        }
        try await api.deleteAccount()
        pushToken = nil
        feedCache?.clear()
        await analytics.flush() // Sends account_deleted, the strongest "didn't like it" there is.
        analytics.reset()
        sessions.forget()
    }

    /// Sends something the user told us (see docs/analytics.md): what they love,
    /// what's wrong, an idea, a recommend score, how they found us, or why they left.
    /// Unlike usage stats, this is sent even with "Share usage stats" off, since
    /// the person chose to send it.
    func sendFeedback(_ kind: Feedback.Kind, body: String? = nil, score: Int? = nil) async throws {
        let trimmed = body?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        let text: String? = trimmed.isEmpty ? nil : String(trimmed.prefix(2000))
        try await api.sendFeedback(Feedback(kind: kind, score: score, body: text,
                                            screen: analytics.screen.map { String($0.prefix(40)) }, platform: "ios",
                                            appVersion: Analytics.bundleVersion.map { String($0.prefix(20)) }))
        analytics.capture("feedback_sent", ["kind": kind.rawValue, "score": score, "has_text": text != nil])
    }
}
