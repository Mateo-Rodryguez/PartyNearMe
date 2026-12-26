import SwiftUI

/// Screens that open on top of a tab, pushed onto its navigation stack.
enum Route: Hashable {
    case post(String)
    case comments(postId: String)
    case user(String)
    case people(userId: String, followers: Bool, title: String)
    case event(String)
    case guests(eventId: String, title: String)
    /// How a party did, for its host.
    case insights(eventId: String)
    /// A new post at a party, from its page.
    case newPost(eventId: String, title: String)
    case invite(eventId: String, title: String)
    case chat(id: String, title: String)
    /// The one-to-one chat with someone, made if it's new.
    case chatWith(userId: String, title: String)
    case notifications
    case search
    case saved
    case settings
    case blocked
    case moderation
    /// Moderators: what people wrote in Send feedback.
    case moderationFeedback
    case feedback
    case safety
    /// The privacy policy or terms, read inside the app.
    case legal(LegalPage)

    /// The name the screen is counted under in analytics. Part of the event contract
    /// shared with Android (docs/analytics.md): never rename one, add a new name instead.
    var screenName: String {
        switch self {
        case .post: return "post"
        case .comments: return "comments"
        case .user: return "profile"
        case let .people(_, followers, _): return followers ? "followers" : "following"
        case .event: return "party"
        case .guests: return "guest_list"
        case .insights: return "party_insights"
        case .newPost: return "new_post"
        case .invite: return "invite"
        case .chat, .chatWith: return "chat"
        case .notifications: return "notifications"
        case .search: return "search"
        case .saved: return "saved"
        case .settings: return "settings"
        case .blocked: return "blocked"
        case .moderation: return "moderation"
        case .moderationFeedback: return "moderation_feedback"
        case .feedback: return "feedback"
        case .safety: return "safety"
        case .legal(let page): return page.rawValue
        }
    }
}

/// Links that open a screen: partynearme://party/<id> and partynearme://post/<id>,
/// which the shared web pages link to, and those pages' own addresses (…/e/<id>, …/p/<id>).
enum DeepLink {
    enum Target: Equatable {
        case party(String)
        case post(String)
    }

    static func parse(_ url: URL) -> Target? {
        let parts: [String]
        switch url.scheme?.lowercased() {
        case AppConfig.appScheme:
            parts = [url.host ?? ""] + url.pathComponents.filter { $0 != "/" }
        case "https":
            parts = url.pathComponents.filter { $0 != "/" }
        default:
            return nil
        }
        guard parts.count == 2, UUID(uuidString: parts[1]) != nil else { return nil }
        switch parts[0] {
        case "party", "e": return .party(parts[1])
        case "post", "p": return .post(parts[1])
        default: return nil
        }
    }
}

extension View {
    /// Lets every screen in a tab push any route.
    func routeDestinations() -> some View {
        navigationDestination(for: Route.self) { route in
            destination(route).analyticsScreen(route.screenName)
        }
    }
}

@MainActor @ViewBuilder
private func destination(_ route: Route) -> some View {
    switch route {
    case .post(let id): PostDetailView(id: id)
    case .comments(let postId): CommentsView(postId: postId)
    case .user(let id): ProfileView(userId: id)
    case let .people(userId, followers, title): PeopleListView(userId: userId, followers: followers, title: title)
    case .event(let id): EventView(id: id)
    case let .guests(eventId, title): GuestListView(eventId: eventId, title: title)
    case let .insights(eventId): InsightsView(eventId: eventId)
    case let .newPost(eventId, title): NewPostView(party: PartyRef(id: eventId, title: title))
    case let .invite(eventId, title): InviteView(eventId: eventId, title: title)
    case let .chat(id, title): ChatView(start: .conversation(id), title: title)
    case let .chatWith(userId, title): ChatView(start: .person(userId), title: title)
    case .notifications: NotificationsView()
    case .search: SearchView()
    case .saved: SavedView()
    case .settings: SettingsView()
    case .blocked: BlockedView()
    case .moderation: ModerationView()
    case .moderationFeedback: ModerationFeedbackView()
    case .feedback: FeedbackView()
    case .safety: SafetyView()
    case .legal(let page): LegalView(page: page)
    }
}

/// A short note in place of a list, such as an error, with a way to try again.
struct ListMessage: View {
    let text: String
    var retry: (() -> Void)?

    var body: some View {
        VStack(spacing: 16) {
            Text(text).multilineTextAlignment(.center).foregroundStyle(Color.appSecondaryText)
            if let retry {
                SecondaryButton(t("Try again"), systemImage: "arrow.clockwise", fullWidth: false, action: retry)
            }
        }
        .frame(maxWidth: .infinity)
        .padding(32)
    }
}

/// The reasons people pick from when reporting; the server stores the English text as given.
let reportReasons = [
    "Spam",
    "Nudity or sexual content",
    "Harassment or hate",
    "Violence or dangerous behaviour",
    "Illegal (e.g. drugs)",
    "Something else",
]

/// A report reason as the person reads it.
func reportReasonLabel(_ reason: String) -> String {
    switch reason {
    case "Spam": t("Spam")
    case "Nudity or sexual content": t("Nudity or sexual content")
    case "Harassment or hate": t("Harassment or hate")
    case "Violence or dangerous behaviour": t("Violence or dangerous behaviour")
    case "Illegal (e.g. drugs)": t("Illegal (e.g. drugs)")
    case "Something else": t("Something else")
    default: reason
    }
}

extension View {
    /// Asks why something is being reported, in a short sheet from the bottom, and sends the report.
    /// A sheet rather than a confirmation dialog: on iOS 26 those float as a bubble pointing at
    /// the whole screen, which looks broken.
    func reportDialog(_ target: Binding<(ReportTarget, String)?>, app: AppModel) -> some View {
        sheet(isPresented: Binding(get: { target.wrappedValue != nil }, set: { if !$0 { target.wrappedValue = nil } })) {
            if let reported = target.wrappedValue {
                ReportReasonSheet { reason in
                    target.wrappedValue = nil
                    Task {
                        do {
                            try await app.api.report(reported.0, id: reported.1, reason: reason)
                            app.show(t("Thanks. We'll review it and let you know."))
                        } catch {
                            app.show(error.userMessage)
                        }
                    }
                }
            }
        }
    }
}

/// The list of report reasons, as a half-height sheet.
private struct ReportReasonSheet: View {
    let pick: (String) -> Void
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            List {
                Section {
                    ForEach(reportReasons, id: \.self) { reason in
                        Button { pick(reason) } label: {
                            HStack {
                                Text(reportReasonLabel(reason)).foregroundStyle(Color.appText)
                                Spacer()
                                Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(Color.appSecondaryText)
                            }
                        }
                    }
                } footer: {
                    Text(t("We review every report."))
                }
                .listRowBackground(Color.appField)
            }
            .scrollContentBackground(.hidden)
            .background(AppBackground())
            .navigationTitle(t("Why are you reporting this?"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button(t("Cancel")) { dismiss() }
                }
            }
        }
        .presentationDetents([.medium, .large])
        .presentationDragIndicator(.visible)
    }
}
