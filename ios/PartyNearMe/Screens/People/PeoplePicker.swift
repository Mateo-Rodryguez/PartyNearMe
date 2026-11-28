import SwiftUI

/// Picks people: the ones you follow first, or anyone by searching. Used to
/// invite people to a party and to tag them in photos. With `initial` people
/// already picked, the button also works with nobody picked, to clear them all.
struct PeoplePicker: View {
    @Environment(AppModel.self) private var app
    @Environment(\.dismiss) private var dismiss
    let title: String
    let button: String
    var max = 20
    let initial: [ListedPerson]
    /// Sends to the picked people; returns true to close the picker.
    let onDone: ([ListedPerson]) async -> Bool

    @State private var query = ""
    @State private var following: [ListedPerson] = []
    @State private var results: [ListedPerson] = []
    @State private var loaded = false
    @State private var picked: [ListedPerson] = []
    @State private var busy = false

    init(title: String, button: String, max: Int = 20, initial: [ListedPerson] = [],
         onDone: @escaping ([ListedPerson]) async -> Bool) {
        self.title = title
        self.button = button
        self.max = max
        self.initial = initial
        self.onDone = onDone
        _picked = State(initialValue: initial)
    }

    private var shown: [ListedPerson] { query.trimmingCharacters(in: .whitespaces).isEmpty ? following : results }

    var body: some View {
        List {
            if !picked.isEmpty {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 12) {
                        ForEach(picked) { person in
                            Button { toggle(person) } label: {
                                VStack(spacing: 4) {
                                    Avatar(url: person.avatarUrl, name: person.name, size: 52)
                                        .overlay(alignment: .topTrailing) {
                                            Image(systemName: "xmark.circle.fill")
                                                .symbolRenderingMode(.palette)
                                                .foregroundStyle(.white, Color.appSecondaryText)
                                        }
                                    Text(person.displayName ?? person.name).font(.caption2).lineLimit(1).frame(width: 60)
                                }
                            }
                            .buttonStyle(.plain)
                            .accessibilityLabel(t("Remove {name}", ["name": person.name]))
                        }
                    }
                    .padding(.vertical, 4)
                }
                .listRowBackground(Color.clear)
                .listRowInsets(EdgeInsets(top: 4, leading: 16, bottom: 4, trailing: 16))
            }
            Section(query.isEmpty ? t("People you follow") : t("Results")) {
                ForEach(shown) { person in
                    Button { toggle(person) } label: { row(person) }
                        .buttonStyle(.plain)
                }
                if loaded && shown.isEmpty {
                    Text(query.isEmpty ? t("Follow people to see them here, or search above.") : t("No one found."))
                        .foregroundStyle(Color.appSecondaryText)
                }
            }
            .listRowBackground(Color.appField)
        }
        .scrollContentBackground(.hidden)
        .background(AppBackground())
        .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .always), prompt: t("Search people"))
        .autocorrectionDisabled()
        .textInputAutocapitalization(.never)
        .navigationTitle(title)
        .navigationBarTitleDisplayMode(.inline)
        .safeAreaInset(edge: .bottom) {
            PrimaryButton(picked.isEmpty ? button : "\(button) (\(picked.count))", busy: busy) {
                busy = true
                Task {
                    if await onDone(picked) { dismiss() }
                    busy = false
                }
            }
            .disabled(picked.isEmpty && initial.isEmpty && !busy)
            .padding(.horizontal, 20)
            .padding(.top, 12)
            .padding(.bottom, 8)
            .background(.bar)
        }
        .task {
            if !loaded {
                following = (try? await app.api.following(app.myId, cursor: nil).users) ?? []
                loaded = true
            }
        }
        .task(id: query) {
            let text = query.trimmingCharacters(in: .whitespaces)
            guard !text.isEmpty else { return results = [] }
            try? await Task.sleep(for: .milliseconds(250))
            guard !Task.isCancelled, let found = try? await app.api.searchUsers(text) else { return }
            results = found.filter { $0.id != app.myId }
        }
    }

    private func row(_ person: ListedPerson) -> some View {
        let selected = picked.contains { $0.id == person.id }
        return HStack(spacing: 12) {
            Avatar(url: person.avatarUrl, name: person.name, size: 44)
            VStack(alignment: .leading, spacing: 1) {
                Text(person.displayName ?? person.name).font(.subheadline.weight(.semibold)).foregroundStyle(Color.appText)
                if let username = person.username {
                    Text("@\(username)").font(.caption).foregroundStyle(Color.appSecondaryText)
                }
            }
            .lineLimit(1)
            Spacer()
            Image(systemName: selected ? "checkmark.circle.fill" : "circle")
                .font(.title2)
                .foregroundStyle(selected ? Color.appAccent : Color.appDivider)
        }
        .contentShape(Rectangle())
        .accessibilityAddTraits(selected ? .isSelected : [])
    }

    private func toggle(_ person: ListedPerson) {
        if let index = picked.firstIndex(where: { $0.id == person.id }) {
            picked.remove(at: index)
        } else if picked.count < max {
            picked.append(person)
        } else {
            app.show(tn("You can pick up to {n} person at once", "You can pick up to {n} people at once", max))
        }
    }
}

/// Changes who is tagged on your post; `onSaved` gets the post back from the server.
struct TagPeopleView: View {
    @Environment(AppModel.self) private var app
    @Environment(\.dismiss) private var dismiss
    let post: Post
    let onSaved: (Post) -> Void

    var body: some View {
        NavigationStack {
            PeoplePicker(title: t("Tag people"), button: t("Save"), initial: post.tags.map(\.listed)) { people in
                do {
                    onSaved(try await app.api.setTags(post.id, userIds: people.map(\.id)))
                    return true
                } catch {
                    app.show(error.userMessage)
                    return false
                }
            }
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button(t("Cancel")) { dismiss() } } }
        }
    }
}

/// Invites people to a party, as chat messages from you.
struct InviteView: View {
    @Environment(AppModel.self) private var app
    let eventId: String
    let title: String

    var body: some View {
        PeoplePicker(title: t("Invite to {party}", ["party": title]), button: t("Send invites")) { people in
            do {
                let result = try await app.api.invite(eventId, userIds: people.map(\.id))
                app.analytics.capture("invites_sent", ["sent": result.sent, "skipped": result.skipped])
                app.show(Self.resultText(sent: result.sent, skipped: result.skipped))
                return result.sent > 0
            } catch {
                app.show(error.userMessage)
                return false
            }
        }
    }

    static func resultText(sent: Int, skipped: Int) -> String {
        let done = sent == 0 ? t("No invites sent") : tn("Invite sent", "{n} invites sent", sent)
        if skipped == 0 { return done }
        return done + ". " + tn("1 person can't get messages from you.", "{n} people can't get messages from you.", skipped)
    }
}
