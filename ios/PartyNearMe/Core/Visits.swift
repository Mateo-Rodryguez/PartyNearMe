import Foundation

/// Counts visits to the app: opening it, or coming back to it after 30+ minutes
/// away (docs/analytics.md, "Visits"). Each one adds 1 to a daily count per
/// platform on our server, and that is all that is sent: the platform and
/// whether someone is signed in. No id of any kind and nothing stored on the
/// phone, so it runs whatever "Share usage stats" says and also counts people
/// who never sign in, which the usage stats can't.
@MainActor
final class Visits {
    private let send: @MainActor (_ signedIn: Bool) async throws -> Void
    private let signedIn: @MainActor () -> Bool
    private let clock: () -> Date
    private var counted = false
    private var backgroundedAt: Date?

    init(signedIn: @escaping @MainActor () -> Bool, clock: @escaping () -> Date = Date.init,
         send: @escaping @MainActor (_ signedIn: Bool) async throws -> Void = { try await Visits.postToAPI(signedIn: $0) }) {
        self.signedIn = signedIn
        self.clock = clock
        self.send = send
    }

    /// The app came to the front: the first time, or after a long break, is a visit.
    func foreground() async {
        let now = clock()
        let away = backgroundedAt.map { now.timeIntervalSince($0) }
        backgroundedAt = nil
        if counted && (away ?? 0) <= Analytics.sessionGap { return }
        counted = true
        // A count is never worth an error.
        try? await send(signedIn())
    }

    /// The app went to the back.
    func background() {
        if backgroundedAt == nil { backgroundedAt = clock() }
    }

    nonisolated static func postToAPI(signedIn: Bool) async throws {
        var request = URLRequest(url: URL(string: "\(AppConfig.apiBase)/visits")!)
        request.httpMethod = "POST"
        request.httpBody = try JSONSerialization.data(withJSONObject: ["platform": "ios", "signed_in": signedIn])
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        _ = try await HTTP.send(request)
    }
}
