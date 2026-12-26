import PhotosUI
import SwiftUI

/// Settings, iOS style: account, privacy, notifications, appearance, Nearby,
/// moderation for moderators, about, sign out and delete account.
struct SettingsView: View {
    @Environment(AppModel.self) private var app
    @Bindable private var prefs = AppPrefs.shared

    @State private var me: OwnProfile?
    @State private var account: AccountSettings?
    @State private var interests: [Interest] = []
    @State private var editing = false
    @State private var avatarItem: PhotosPickerItem?
    @State private var confirmSignOut = false
    @State private var confirmDelete = false
    @State private var deleting = false
    /// "What made you leave?", asked when deleting the account.
    @State private var leavingReason = ""

    var body: some View {
        Form {
            accountSection
            privacySection
            notificationsSection
            Section(t("Appearance")) {
                // iOS keeps each app's language in the phone's Settings > Meetbry > Language.
                Button {
                    if let settings = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(settings) }
                } label: {
                    LabeledContent(t("Language"), value: I18n.languages.first { $0.code == I18n.language }?.name ?? "English")
                        .foregroundStyle(Color.primary)
                }
                Picker(t("Theme"), selection: $prefs.theme) {
                    ForEach(AppPrefs.Theme.allCases) { Text($0.label).tag($0) }
                }
                Toggle(t("Hide like counts"), isOn: $prefs.hideLikeCounts)
            }
            .listRowBackground(Color.appField)
            Section {
                Picker(t("Search distance"), selection: $prefs.radiusKm) {
                    ForEach(AppPrefs.radiusChoices, id: \.self) { Text(prefs.radiusLabel($0)).tag($0) }
                }
                Picker(t("Distances in"), selection: $prefs.miles) {
                    Text(t("Kilometres")).tag(false)
                    Text(t("Miles")).tag(true)
                }
            } header: {
                Text(t("Nearby"))
            } footer: {
                Text(t("How far Nearby looks for parties."))
            }
            .listRowBackground(Color.appField)
            if me?.isModerator == true {
                Section(t("Moderation")) {
                    NavigationLink(value: Route.moderation) { Label(t("Reports to review"), systemImage: "shield.lefthalf.filled") }
                    NavigationLink(value: Route.moderationFeedback) { Label(t("Feedback from people"), systemImage: "heart.text.square") }
                }
                .listRowBackground(Color.appField)
            }
            Section {
                NavigationLink(value: Route.feedback) {
                    VStack(alignment: .leading, spacing: 2) {
                        Label(t("Send feedback"), systemImage: "heart.text.square")
                        Text(t("What you love, what's not working, or an idea")).font(.caption).foregroundStyle(Color.appSecondaryText)
                    }
                }
                if AppConfig.posthogKey != nil {
                    Toggle(isOn: shareUsage) {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(t("Share usage stats"))
                            Text(t("Which screens and features get used, never what you post or say"))
                                .font(.caption).foregroundStyle(Color.appSecondaryText)
                        }
                    }
                }
            } header: {
                Text(t("Help make Meetbry better"))
            }
            .listRowBackground(Color.appField)
            Section(t("About")) {
                Button { app.walkthrough.start(replay: true) } label: {
                    VStack(alignment: .leading, spacing: 2) {
                        Label(t("Show the app tour"), systemImage: "play.circle")
                        Text(t("A quick look at finding parties, RSVPs and chat")).font(.caption).foregroundStyle(Color.appSecondaryText)
                    }
                }
                .foregroundStyle(Color.appText)
                NavigationLink(value: Route.legal(.privacy)) { Label(t("Privacy policy"), systemImage: "hand.raised") }
                NavigationLink(value: Route.legal(.terms)) { Label(t("Terms"), systemImage: "doc.text") }
                LabeledContent(t("Version"), value: Self.version)
            }
            .listRowBackground(Color.appField)
            Section {
                Button(t("Sign out"), role: .destructive) { confirmSignOut = true }
                Button(role: .destructive) { confirmDelete = true } label: {
                    HStack {
                        Text(t("Delete account"))
                        if deleting { Spacer(); ProgressView() }
                    }
                }
                .disabled(deleting)
            } footer: {
                Text(t("Deleting your account permanently removes your profile, photos, parties and messages."))
            }
            .listRowBackground(Color.appField)
        }
        .tint(Color.appAccent)
        .scrollContentBackground(.hidden)
        .background(AppBackground())
        .navigationTitle(t("Settings"))
        .navigationBarTitleDisplayMode(.inline)
        .task { await load() }
        .sheet(isPresented: $editing) {
            if let me { EditProfileView(profile: me) { self.me = $0 } }
        }
        .onChange(of: avatarItem) { _, item in if let item { Task { await changeAvatar(item) } } }
        .alert(t("Sign out?"), isPresented: $confirmSignOut) {
            Button(t("Sign out"), role: .destructive) { Task { await app.signOut() } }
            Button(t("Cancel"), role: .cancel) {}
        }
        .alert(t("Delete your account?"), isPresented: $confirmDelete) {
            // The one moment someone tells us what we got wrong; kept without their account.
            TextField(t("What made you leave? (optional)"), text: $leavingReason)
            Button(t("Delete account"), role: .destructive, action: deleteAccount)
            Button(t("Cancel"), role: .cancel) { leavingReason = "" }
        } message: {
            Text(t("Your profile, photos, parties and messages are deleted for good. This can't be undone."))
        }
    }

    // MARK: Sections

    private var accountSection: some View {
        Section(t("Account")) {
            Button { editing = true } label: {
                HStack(spacing: 12) {
                    Avatar(url: me?.avatarUrl, name: me?.name ?? "?", size: 48)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(me?.name ?? t("Your profile")).font(.headline).foregroundStyle(Color.appText)
                        Text(t("Edit name, username and bio")).font(.footnote).foregroundStyle(Color.appSecondaryText)
                    }
                    Spacer()
                    Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(Color.appSecondaryText)
                }
            }
            .disabled(me == nil)
            PhotosPicker(selection: $avatarItem, matching: .images) {
                Label(me?.avatarUrl == nil ? t("Add a profile picture") : t("Change profile picture"), systemImage: "camera")
            }
            if me?.avatarUrl != nil {
                Button(t("Remove profile picture"), systemImage: "person.crop.circle.badge.minus", role: .destructive, action: removeAvatar)
            }
            NavigationLink {
                RelationshipPicker(selection: relationship)
            } label: {
                HStack(spacing: 12) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(t("Relationship status"))
                        Text(t("People see the heart, never the word")).font(.caption).foregroundStyle(Color.appSecondaryText)
                    }
                    Spacer()
                    RelationshipHeart(status: me?.relationshipStatus, size: 18)
                }
            }
            .disabled(me == nil)
            NavigationLink {
                InterestsPicker(all: interests, chosen: Set(me?.interestIds ?? [])) { me = $0 }
            } label: {
                LabeledContent(t("Interests"), value: interestSummary)
            }
            .disabled(me == nil || interests.isEmpty)
        }
        .listRowBackground(Color.appField)
    }

    private var privacySection: some View {
        Section(t("Privacy and safety")) {
            Picker(t("Who can message you"), selection: accountBinding(\.messagesFrom)) {
                Text(t("Everyone")).tag("everyone")
                Text(t("People you follow")).tag("following")
            }
            .disabled(account == nil)
            Picker(t("Who sees the parties you're going to"), selection: accountBinding(\.rsvpsVisibleTo)) {
                Text(t("Friends")).tag("mutual")
                Text(t("All followers")).tag("followers")
                Text(t("Nobody")).tag("nobody")
            }
            .disabled(account == nil)
            NavigationLink(value: Route.blocked) { Text(t("Blocked accounts")) }
            NavigationLink(value: Route.safety) { Label(t("How we keep you safe"), systemImage: "lock.shield") }
        }
        .listRowBackground(Color.appField)
    }

    private var notificationsSection: some View {
        Section {
            Toggle(t("Messages"), isOn: accountBinding(\.pushMessages))
            Toggle(t("Comments and tags"), isOn: accountBinding(\.pushComments))
            Toggle(t("Guests for your parties"), isOn: accountBinding(\.pushRsvps))
            Toggle(t("Party reminders"), isOn: accountBinding(\.pushReminders))
        } header: {
            Text(t("Push notifications"))
        } footer: {
            Text(t("Reminders come before parties you're going to, or if one is cancelled."))
        }
        .disabled(account == nil)
        .listRowBackground(Color.appField)
    }

    private var interestSummary: String {
        let names = interests.filter { (me?.interestIds ?? []).contains($0.id) }.map(\.name)
        return names.isEmpty ? t("None") : names.count <= 2 ? names.joined(separator: ", ") : tn("{n} picked", "{n} picked", names.count)
    }

    static var version: String {
        let info = Bundle.main.infoDictionary
        let version = info?["CFBundleShortVersionString"] as? String ?? "?"
        let build = info?["CFBundleVersion"] as? String ?? "?"
        return "\(version) (\(build))"
    }

    // MARK: Changes

    private var relationship: Binding<String?> {
        Binding(get: { me?.relationshipStatus }, set: { status in
            let before = me?.relationshipStatus
            me?.relationshipStatus = status
            Task {
                do {
                    me = try await app.api.setRelationshipStatus(status)
                } catch {
                    me?.relationshipStatus = before
                    app.show(error.userMessage)
                }
            }
        })
    }

    /// A setting that saves to the server when changed, and goes back if that fails.
    private func accountBinding<Value>(_ path: WritableKeyPath<AccountSettings, Value>) -> Binding<Value> {
        Binding(get: { (account ?? AccountSettings())[keyPath: path] }, set: { value in
            guard let before = account else { return }
            account?[keyPath: path] = value
            guard let changed = account else { return }
            Task {
                do {
                    account = try await app.api.updateSettings(changed)
                } catch {
                    account = before
                    app.show(error.userMessage)
                }
            }
        })
    }

    private func load() async {
        if let profile = try? await app.api.me() { me = profile }
        if let settings = try? await app.api.settings() { account = settings }
        if let kinds = try? await app.api.interests() { interests = kinds }
        if me == nil { app.show(t("Couldn't load your settings. Check your connection.")) }
    }

    private func changeAvatar(_ item: PhotosPickerItem) async {
        defer { avatarItem = nil }
        guard let data = try? await item.loadTransferable(type: Data.self),
              let photo = await Task.detached(operation: { PickedPhoto.make(from: data) }).value
        else { return app.show(t("That photo couldn't be opened")) }
        do {
            try await app.api.setAvatar(uploadId: try await app.api.uploadPhoto(photo.jpeg))
            app.show(t("Your new picture shows once it's been checked"))
        } catch {
            app.show(error.userMessage)
        }
    }

    private func removeAvatar() {
        let before = me?.avatarUrl
        me?.avatarUrl = nil
        Task {
            do {
                try await app.api.removeAvatar()
            } catch {
                me?.avatarUrl = before
                app.show(error.userMessage)
            }
        }
    }

    /// Usage stats on or off. Turning off is counted just before it takes effect, so we know how many do.
    private var shareUsage: Binding<Bool> {
        Binding(get: { prefs.shareUsage }, set: { on in
            if !on { app.analytics.capture("usage_stats_turned_off") }
            prefs.shareUsage = on
            if on { app.analytics.capture("usage_stats_turned_on") }
            Task { await app.analytics.flush() }
        })
    }

    private func deleteAccount() {
        deleting = true
        let reason = leavingReason
        Task {
            do {
                // On success the session ends and the app returns to sign-in by itself.
                try await app.deleteAccount(reason: reason)
            } catch {
                app.show(error.userMessage)
            }
            deleting = false
        }
    }
}

/// Picks the heart next to your name. The same rows as Android and the web: the
/// heart (or a dash for none), what it means and how it looks, and a tick.
private struct RelationshipPicker: View {
    @Binding var selection: String?

    private static var options: [(id: String?, meaning: String, look: String)] {
        [
            (nil, t("Don't show"), t("Nothing next to your name")),
            ("taken", t("In a relationship"), t("Full red heart")),
            ("talking", t("Talking to someone"), t("Half-filled heart")),
            ("single", t("Single and looking"), t("Outlined heart")),
        ]
    }

    var body: some View {
        Form {
            Section {
                ForEach(Self.options, id: \.meaning) { option in
                    Button {
                        selection = option.id
                    } label: {
                        HStack(spacing: 14) {
                            Group {
                                if option.id == nil {
                                    Text(verbatim: "—").font(.title3).foregroundStyle(Color.appSecondaryText)
                                } else {
                                    RelationshipHeart(status: option.id, size: 24)
                                }
                            }
                            .frame(width: 30)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(option.meaning).foregroundStyle(Color.appText)
                                Text(option.look).font(.footnote).foregroundStyle(Color.appSecondaryText)
                            }
                            Spacer()
                            if selection == option.id {
                                Image(systemName: "checkmark").font(.body.weight(.semibold)).foregroundStyle(Color.appAccent)
                            }
                        }
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityAddTraits(selection == option.id ? .isSelected : [])
                }
            } footer: {
                Text(t("A small heart shows next to your name on your profile. People see the heart, never the words."))
            }
            .listRowBackground(Color.appField)
        }
        .scrollContentBackground(.hidden)
        .background(AppBackground())
        .navigationTitle(t("Relationship status"))
        .navigationBarTitleDisplayMode(.inline)
    }
}

/// Picks interests; the feed shows more of them.
private struct InterestsPicker: View {
    @Environment(AppModel.self) private var app
    @Environment(\.dismiss) private var dismiss
    let all: [Interest]
    let onSaved: (OwnProfile) -> Void
    @State private var picked: Set<Int>
    @State private var busy = false
    private let chosen: Set<Int>

    init(all: [Interest], chosen: Set<Int>, onSaved: @escaping (OwnProfile) -> Void) {
        self.all = all
        self.chosen = chosen
        self.onSaved = onSaved
        _picked = State(initialValue: chosen)
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Text(t("Pick what you're into. Your feed shows more of it.")).secondaryStyle()
                FlowLayout(spacing: 8) {
                    ForEach(all) { interest in
                        ChoiceChip(title: interest.name, selected: picked.contains(interest.id)) {
                            if picked.contains(interest.id) { picked.remove(interest.id) } else { picked.insert(interest.id) }
                        }
                    }
                }
            }
            .padding(20)
        }
        .background(AppBackground())
        .navigationTitle(t("Interests"))
        .navigationBarTitleDisplayMode(.inline)
        .safeAreaInset(edge: .bottom) {
            PrimaryButton(t("Save"), busy: busy) {
                busy = true
                Task {
                    do {
                        onSaved(try await app.api.setInterests(all.map(\.id).filter(picked.contains)))
                        dismiss()
                    } catch {
                        app.show(error.userMessage)
                    }
                    busy = false
                }
            }
            .disabled(picked == chosen && !busy)
            .padding(.horizontal, 20)
            .padding(.vertical, 8)
            .background(.bar)
        }
    }
}
