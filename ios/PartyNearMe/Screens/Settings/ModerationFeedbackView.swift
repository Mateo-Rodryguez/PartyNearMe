import SwiftUI

/// Moderators read what people wrote in Send feedback and tell them what
/// happened to it: planned, shipped (they get one "You asked, we built it"
/// notification), marked helpful, a short reply, or the founding member badge.
/// Moderator-only, so it stays in English like Reports to review.
struct ModerationFeedbackView: View {
    @Environment(AppModel.self) private var app
    @State private var filter: String?
    @State private var items: [FeedbackItem]?
    @State private var error: String?
    @State private var replying: FeedbackItem?
    @State private var note = ""
    @State private var founding: FeedbackItem?

    private static let filters: [(id: String?, label: String)] = [(nil, "All"), ("received", "New"), ("planned", "Planned"), ("shipped", "Shipped")]

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                FlowLayout(spacing: 8) {
                    ForEach(Self.filters, id: \.label) { f in
                        ChoiceChip(title: f.label, selected: filter == f.id) { filter = f.id }
                    }
                }
                LazyVStack(spacing: 14) {
                    ForEach(items ?? []) { item in card(item) }
                }
            }
            .padding(16)
        }
        .overlay {
            if items == nil, let error {
                ListMessage(text: error) { Task { await load() } }
            } else if items == nil {
                ProgressView()
            } else if items?.isEmpty == true {
                ContentUnavailableView("Nothing here", systemImage: "tray", description: Text("Messages from Send feedback show up here."))
            }
        }
        .refreshable { await load() }
        .background(AppBackground())
        .navigationTitle("Feedback")
        .navigationBarTitleDisplayMode(.inline)
        .task(id: filter) { items = nil; await load() }
        .alert("Reply to this message", isPresented: Binding(get: { replying != nil }, set: { if !$0 { replying = nil } })) {
            TextField("Added in the next update", text: $note)
            Button("Cancel", role: .cancel) {}
            Button("Save") {
                guard let item = replying else { return }
                let text = String(note.trimmingCharacters(in: .whitespacesAndNewlines).prefix(300))
                change(item, FeedbackUpdate(note: text.isEmpty ? nil : text, clearNote: text.isEmpty),
                       done: text.isEmpty ? "Reply removed" : "Reply saved. They see it under their message.") { $0.note = text.isEmpty ? nil : text }
            }
        } message: {
            Text("A short note they see under their message. Never promise money or prizes.")
        }
        .confirmationDialog("Give \(founding?.sender?.name ?? "them") the founding member badge?",
                            isPresented: Binding(get: { founding != nil }, set: { if !$0 { founding = nil } }), titleVisibility: .visible) {
            Button("Give badge") {
                guard let item = founding else { return }
                change(item, FeedbackUpdate(helpful: true, giveFounding: true), done: "Founding badge given") {
                    $0.helpful = true
                    $0.sender?.foundingMember = true
                }
            }
        } message: {
            Text("It shows on their profile, and they get a thank-you notification.")
        }
    }

    private func card(_ item: FeedbackItem) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text([kind(item.kind), FeedbackStatus.label(item.status), item.helpful ? "✦ helpful" : nil, Formatting.timeAgo(item.createdAt),
                  [item.platform, item.appVersion].compactMap { $0 }.joined(separator: " "), item.screen]
                .compactMap { $0 }.joined(separator: " · "))
                .font(.caption).foregroundStyle(Color.appSecondaryText)
            if let sender = item.sender {
                NavigationLink(value: Route.user(sender.id)) {
                    HStack(spacing: 8) {
                        Avatar(url: sender.avatarUrl, name: sender.name, size: 28)
                        Text(sender.name).font(.subheadline.weight(.semibold)).foregroundStyle(Color.appText)
                        if sender.foundingMember { FoundingBadge() }
                    }
                }
                .buttonStyle(.plain)
            } else {
                Text("Their account was deleted").font(.caption).foregroundStyle(Color.appSecondaryText)
            }
            Text(item.body).font(.subheadline).foregroundStyle(Color.appText)
            if let note = item.note {
                Text("Your reply: \u{201C}\(note)\u{201D}").font(.caption).foregroundStyle(Color.appSecondaryText)
            }
            FlowLayout(spacing: 8) {
                if item.status == "received" {
                    Button("Planned") { change(item, FeedbackUpdate(status: "planned"), done: "Marked planned") { $0.status = "planned" } }
                }
                if item.status != "shipped", item.sender != nil {
                    Button("Shipped") {
                        change(item, FeedbackUpdate(status: "shipped"), done: "Shipped. They get a \"You asked, we built it\" notification.") {
                            $0.status = "shipped"
                        }
                    }
                    .buttonStyle(.borderedProminent)
                }
                Button(item.helpful ? "Helpful ✓" : "Helpful") {
                    let on = !item.helpful
                    change(item, FeedbackUpdate(helpful: on), done: on ? "Marked helpful" : "No longer marked helpful") { $0.helpful = on }
                }
                Button(item.note == nil ? "Reply" : "Edit reply") { note = item.note ?? ""; replying = item }
                if let sender = item.sender, !sender.foundingMember {
                    Button("Give founding badge") { founding = item }
                }
            }
            .buttonStyle(.bordered)
            .controlSize(.small)
            .tint(Color.appAccent)
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(RoundedRectangle(cornerRadius: 18, style: .continuous).fill(Color.appField))
    }

    private func kind(_ kind: String) -> String {
        switch kind {
        case "love": return "Loves"
        case "problem": return "Problem"
        default: return "Idea"
        }
    }

    private func load() async {
        do {
            items = try await app.api.moderationFeedback(status: filter)
            error = nil
        } catch is CancellationError {
        } catch {
            self.error = error.userMessage
        }
    }

    private func change(_ item: FeedbackItem, _ update: FeedbackUpdate, done: String, apply: @escaping (inout FeedbackItem) -> Void) {
        Task {
            do {
                try await app.api.updateFeedback(item.id, update)
                if let index = items?.firstIndex(where: { $0.id == item.id }) { apply(&items![index]) }
                app.show(done)
            } catch {
                app.show(error.userMessage)
            }
        }
    }
}
