import SwiftUI

/// A party's guest list, for its host: people asking to join (let in or decline)
/// and people going (tick them off at the door, or take them off).
struct GuestListView: View {
    @Environment(AppModel.self) private var app
    let eventId: String
    let title: String

    @State private var guests: GuestList?
    @State private var error: String?
    @State private var removing: Person?
    @State private var blocking: Person?

    init(eventId: String, title: String) {
        self.eventId = eventId
        self.title = title
    }

    var body: some View {
        List {
            if let guests {
                if !guests.requested.isEmpty || guests.going.isEmpty {
                    Section {
                        if guests.requested.isEmpty {
                            Text("No one is waiting.").foregroundStyle(Color.appSecondaryText)
                        }
                        ForEach(guests.requested) { person in
                            GuestRow(person: person) {
                                Button("Decline") { decline(person) }
                                    .buttonStyle(.bordered)
                                    .tint(Color.appSecondaryText)
                                Button("Let in") { approve(person) }
                                    .buttonStyle(.borderedProminent)
                                    .tint(Color.appAccent)
                            }
                            .swipeActions {
                                Button(t("Block"), role: .destructive) { blocking = person }
                            }
                        }
                    } header: {
                        Text("Asking to join · \(guests.requested.count)")
                    }
                }
                Section {
                    if guests.going.isEmpty {
                        Text("No one yet. People going show up here.").foregroundStyle(Color.appSecondaryText)
                    }
                    ForEach(guests.going) { guest in
                        GuestRow(person: guest.person) {
                            if guest.checkedIn {
                                Button { setArrived(guest, false) } label: { Label(t("Here"), systemImage: "checkmark") }
                                    .buttonStyle(.borderedProminent)
                                    .tint(Color.appAccent)
                            } else {
                                Button(t("Arrived?")) { setArrived(guest, true) }
                                    .buttonStyle(.bordered)
                                    .tint(Color.appSecondaryText)
                            }
                        }
                        .swipeActions {
                            Button("Remove", role: .destructive) { removing = guest.person }
                            Button(t("Block")) { blocking = guest.person }.tint(.gray)
                        }
                    }
                } header: {
                    Text(t("Going · {n} · {here} here", ["n": guests.going.count, "here": guests.going.filter(\.checkedIn).count]))
                } footer: {
                    Text("Tick people off as they arrive, for your insights. Swipe left on someone to take them off the list.")
                }
            } else if let error {
                ListMessage(text: error) { Task { await load() } }
                    .listRowBackground(Color.clear)
            } else {
                ProgressView().frame(maxWidth: .infinity).padding(40).listRowBackground(Color.clear)
            }
        }
        .scrollContentBackground(.hidden)
        .background(AppBackground())
        .refreshable { await load() }
        .navigationTitle("Guest list")
        .navigationBarTitleDisplayMode(.inline)
        .task { if guests == nil { await load() } }
        .confirmationDialog("Take \(removing?.name ?? "them") off the list?",
                            isPresented: Binding(get: { removing != nil }, set: { if !$0 { removing = nil } }),
                            titleVisibility: .visible, presenting: removing) { person in
            Button("Remove", role: .destructive) { remove(person) }
        } message: { _ in
            Text("They won't see where \(title) is any more.")
        }
        .confirmationDialog(t("Block {name}?", ["name": blocking?.name ?? ""]),
                            isPresented: Binding(get: { blocking != nil }, set: { if !$0 { blocking = nil } }),
                            titleVisibility: .visible, presenting: blocking) { person in
            Button(t("Block"), role: .destructive) { block(person) }
        } message: { _ in
            Text(t("They come off this list and can't see your parties, RSVP to them, follow you or message you. They aren't told."))
        }
    }

    private func load() async {
        error = nil
        do {
            guests = try await app.api.guests(eventId)
        } catch is CancellationError {
        } catch {
            if guests == nil { self.error = error.userMessage } else { app.show(error.userMessage) }
        }
    }

    private func approve(_ person: Person) {
        let before = guests
        withAnimation {
            guests?.requested.removeAll { $0.id == person.id }
            guests?.going.insert(Guest(person), at: 0)
        }
        Task {
            do {
                try await app.api.approveGuest(eventId, userId: person.id)
            } catch {
                guests = before
                app.show(error.userMessage)
            }
        }
    }

    private func decline(_ person: Person) {
        let before = guests
        withAnimation { guests?.requested.removeAll { $0.id == person.id } }
        send(before) { try await app.api.removeGuest(eventId, userId: person.id) }
    }

    private func remove(_ person: Person) {
        let before = guests
        withAnimation { guests?.going.removeAll { $0.id == person.id } }
        send(before) { try await app.api.removeGuest(eventId, userId: person.id) }
    }

    /// Blocking cuts every tie (docs/security.md): the server takes them off your parties and unfollows both ways.
    private func block(_ person: Person) {
        let before = guests
        withAnimation {
            guests?.requested.removeAll { $0.id == person.id }
            guests?.going.removeAll { $0.id == person.id }
        }
        Task {
            do {
                try await app.api.setBlocked(person.id, blocked: true)
                app.show(t("{name} is blocked", ["name": person.name]))
            } catch {
                guests = before
                app.show(error.userMessage)
            }
        }
    }

    private func setArrived(_ guest: Guest, _ arrived: Bool) {
        let before = guests
        if let index = guests?.going.firstIndex(where: { $0.id == guest.id }) { guests?.going[index].checkedIn = arrived }
        send(before) { try await app.api.setGuestCheckIn(eventId, userId: guest.id, arrived: arrived) }
    }

    /// Runs the change on the server, putting the list back if it fails.
    private func send(_ before: GuestList?, _ change: @escaping () async throws -> Void) {
        Task {
            do {
                try await change()
            } catch {
                guests = before
                app.show(error.userMessage)
            }
        }
    }
}

private struct GuestRow<Actions: View>: View {
    let person: Person
    @ViewBuilder let actions: () -> Actions

    var body: some View {
        HStack(spacing: 12) {
            Avatar(url: person.avatarUrl, name: person.name, size: 44)
            VStack(alignment: .leading, spacing: 1) {
                Text(person.displayName ?? person.name).font(.subheadline.weight(.semibold)).foregroundStyle(Color.appText)
                if let username = person.username {
                    Text("@\(username)").font(.caption).foregroundStyle(Color.appSecondaryText)
                }
            }
            .lineLimit(1)
            Spacer(minLength: 8)
            HStack(spacing: 8) { actions() }
                .font(.footnote.weight(.semibold))
                .lineLimit(1)
                .controlSize(.small)
                .fixedSize()
        }
        .listRowBackground(Color.appField)
        .padding(.vertical, 2)
    }
}
