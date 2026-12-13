import SwiftUI

/// Likes, comments, tags, follows, RSVPs, requests and reminders, new ones first.
/// Opening the list clears the bell's badge.
struct NotificationsView: View {
    @Environment(AppModel.self) private var app
    @State private var items: [AppNotification]?
    @State private var error: String?

    var body: some View {
        ScrollView {
            if let items {
                let fresh = items.filter(\.unread), earlier = items.filter { !$0.unread }
                LazyVStack(alignment: .leading, spacing: 0) {
                    if !fresh.isEmpty {
                        header(t("New"))
                        ForEach(fresh) { NotificationRow(notification: $0) }
                    }
                    if !earlier.isEmpty {
                        header(t("Earlier"))
                        ForEach(earlier) { NotificationRow(notification: $0) }
                    }
                }
                .padding(.bottom, 24)
            }
        }
        .overlay {
            if items == nil, let error {
                ListMessage(text: error) { Task { await load() } }
            } else if items == nil {
                ListSkeleton(size: 44)
            } else if items?.isEmpty == true {
                ContentUnavailableView {
                    Label(t("Nothing yet"), systemImage: "bell")
                } description: {
                    Text(t("When people like or comment on your photos, follow you or say they're going to your parties, you'll see it here."))
                }
            }
        }
        .refreshable { await load() }
        .background(AppBackground())
        .navigationTitle(t("Notifications"))
        .navigationBarTitleDisplayMode(.inline)
        .task { if items == nil { await load() } }
    }

    private func header(_ text: String) -> some View {
        Text(text).font(.headline).foregroundStyle(Color.appText).padding(.horizontal, 20).padding(.top, 14).padding(.bottom, 6)
    }

    private func load() async {
        do {
            let page = try await app.api.notifications()
            items = page.notifications.filter { AppNotification.known.contains($0.type) }
            error = nil
            if page.unreadCount > 0 { try? await app.api.markNotificationsSeen() }
            app.unreadNotifications = 0
        } catch is CancellationError {
        } catch {
            self.error = error.userMessage
        }
    }
}

private struct NotificationRow: View {
    @Environment(AppModel.self) private var app
    let notification: AppNotification

    var body: some View {
        Group {
            if let route {
                NavigationLink(value: route) { row }.buttonStyle(.plain)
            } else {
                row
            }
        }
    }

    private var route: Route? {
        let n = notification
        switch n.type {
        case "like", "tag": return n.postId.map { .post($0) }
        case "comment": return n.postId.map { .comments(postId: $0) }
        case "follow": return n.actor.map { .user($0.id) }
        case "request": return n.eventId.map { .guests(eventId: $0, title: n.eventTitle ?? t("Your party")) }
        case "feedback_shipped": return .feedback
        case "founding": return .user(app.myId)
        case "report_actioned", "report_dismissed": return .safety
        default: return n.eventId.map { .event($0) }
        }
    }

    private var row: some View {
        HStack(spacing: 12) {
            if AppNotification.fromUs.contains(notification.type) {
                Circle().fill(Brand.gradient).frame(width: 48, height: 48)
                    .overlay(Image(systemName: "sparkle").font(.title3.weight(.bold)).foregroundStyle(.white))
                    .accessibilityHidden(true)
            } else if let actor = notification.actor {
                Avatar(url: actor.avatarUrl, name: actor.name, size: 48, ring: notification.unread)
            } else {
                PartyCover(url: notification.eventCoverUrl, title: notification.eventTitle ?? notification.id, showsTitle: false)
                    .frame(width: 48, height: 48)
                    .clipShape(Circle())
            }
            VStack(alignment: .leading, spacing: 2) {
                Text(Self.text(for: notification)).font(.subheadline).foregroundStyle(Color.appText).lineLimit(3)
                Text(Formatting.timeAgo(notification.createdAt)).font(.caption).foregroundStyle(Color.appSecondaryText)
            }
            Spacer(minLength: 8)
            if let thumbnail = notification.postThumbnailUrl.flatMap({ URL(string: $0) }) {
                RemoteImage(url: thumbnail)
                    .frame(width: 48, height: 48)
                    .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
            } else if notification.type == "rsvp" || notification.type == "request" {
                PartyCover(url: notification.eventCoverUrl, title: notification.eventTitle ?? notification.id, showsTitle: false)
                    .frame(width: 48, height: 48)
                    .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
            }
        }
        .padding(.horizontal, 20)
        .padding(.vertical, 10)
        .background(notification.unread ? Color.appAccent.opacity(0.08) : .clear)
        .contentShape(Rectangle())
    }

    /// "Sam liked your photo." with the names in bold.
    static func text(for n: AppNotification) -> AttributedString {
        func bold(_ s: String) -> AttributedString {
            var a = AttributedString(s)
            a.inlinePresentationIntent = .stronglyEmphasized
            return a
        }
        switch n.type {
        case "feedback_shipped":
            return bold(t("You asked, we built it.")) + AttributedString(" " + t("What you suggested is in Meetbry now: “{idea}”", ["idea": n.commentText ?? ""]))
        case "founding":
            return bold(t("You're a founding member.")) + AttributedString(" " + t("Thanks for helping shape Meetbry. Your badge is on your profile now."))
        case "report_actioned":
            return bold(t("We reviewed your report.")) + AttributedString(" " + t("We took action. Thanks for helping keep Meetbry safe."))
        case "report_dismissed":
            return bold(t("We reviewed your report.")) + AttributedString(" " + t("It's within our rules, so it stays up. You can still block anyone you'd rather not see."))
        default: break
        }
        let parts: [String: AttributedString] = [
            "name": bold(n.actor?.name ?? t("Someone")),
            "party": bold(n.eventTitle ?? t("your party")),
            "comment": AttributedString(n.commentText ?? ""),
        ]
        let text = switch n.type {
        case "like": t("{name} liked your photo.")
        case "comment": t("{name} commented: {comment}")
        case "tag": t("{name} tagged you in a photo.")
        case "follow": t("{name} started following you.")
        case "request": t("{name} asked to come to {party}.")
        case "rsvp": t("{name} is going to {party}.")
        default: t("{party} is coming up soon. Get ready!")
        }
        return filled(text, parts)
    }

    /// Puts [parts] where the translated text has their {placeholders}, so each language orders the words its own way.
    static func filled(_ text: String, _ parts: [String: AttributedString]) -> AttributedString {
        var out = AttributedString()
        var rest = Substring(text)
        while let open = rest.firstIndex(of: "{"), let close = rest[open...].firstIndex(of: "}") {
            out += AttributedString(String(rest[..<open]))
            let name = String(rest[rest.index(after: open)..<close])
            out += parts[name] ?? AttributedString(String(rest[open...close]))
            rest = rest[rest.index(after: close)...]
        }
        return out + AttributedString(String(rest))
    }
}
