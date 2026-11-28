import CoreLocation
import PhotosUI
import SwiftUI

/// A party a post can be attached to.
struct PartyRef: Hashable, Identifiable {
    let id: String
    let title: String
}

/// The "+" tab: pick or take up to ten photos, write a caption, pick the party it
/// was at, and share. Opened from a party's page, the post goes to that party.
struct NewPostView: View {
    @Environment(AppModel.self) private var app
    @Environment(\.dismiss) private var dismiss
    /// Set when opened from a party's page; the screen closes after posting.
    let preset: PartyRef?
    /// Called once the post is made, so Home can refresh and show it.
    let onPosted: () -> Void

    static let maxPhotos = 10
    /// Parties you can post to: ones that started up to this long ago, or haven't started yet.
    static let recentParty: TimeInterval = 3 * 86400

    @State private var party: PartyRef?
    @State private var parties: [PartyRef] = []

    @State private var picked: [PhotosPickerItem] = []
    @State private var photos: [PickedPhoto] = []
    @State private var caption = ""
    @State private var place = ""
    @State private var addLocation = true
    @State private var showCamera = false
    @State private var tagged: [ListedPerson] = []
    @State private var pickingTags = false
    @State private var loadingPhotos = false
    @State private var progress: Double?
    @State private var error: String?

    init(party: PartyRef? = nil, onPosted: @escaping () -> Void = {}) {
        preset = party
        self.onPosted = onPosted
        _party = State(initialValue: party)
    }

    private var sharing: Bool { progress != nil }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                if photos.isEmpty {
                    emptyPicker
                } else {
                    photoStrip
                }
                PartyField(t("Caption"), text: $caption, prompt: t("Write a caption…"))
                    .textInputAutocapitalization(.sentences)
                    .onChange(of: caption) { _, new in if new.count > 2200 { caption = String(new.prefix(2200)) } }
                partyPicker
                tagRow
                PartyField(t("Place (optional)"), text: $place, prompt: "e.g. Fabric, London")
                    .textInputAutocapitalization(.words)
                    .onChange(of: place) { _, new in if new.count > 120 { place = String(new.prefix(120)) } }
                Toggle(isOn: $addLocation) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(t("Show it to people nearby")).font(.subheadline.weight(.semibold))
                        Text(t("Adds the area you're in, never the exact spot")).font(.caption).foregroundStyle(Color.appSecondaryText)
                    }
                }
                .tint(Color.appAccent)
                .padding(.vertical, 4)
                ErrorText(message: error)
            }
            .padding(20)
            .padding(.bottom, 96)
        }
        .scrollDismissesKeyboard(.interactively)
        .background(AppBackground())
        .safeAreaInset(edge: .bottom) { shareBar }
        .navigationTitle(preset == nil ? t("New post") : t("Post to the party"))
        .navigationBarTitleDisplayMode(.inline)
        .task { if preset == nil { await loadParties() } }
        .onChange(of: picked) { _, items in Task { await load(items) } }
        .sheet(isPresented: $pickingTags) {
            NavigationStack {
                PeoplePicker(title: t("Tag people"), button: t("Done"), initial: tagged) { people in
                    tagged = people
                    return true
                }
                .toolbar { ToolbarItem(placement: .cancellationAction) { Button(t("Cancel")) { pickingTags = false } } }
            }
        }
        .fullScreenCover(isPresented: $showCamera) {
            CameraPicker { image in
                if photos.count < Self.maxPhotos, let photo = PickedPhoto.make(from: image) { photos.append(photo) }
            }
            .ignoresSafeArea()
        }
    }

    @ViewBuilder private var partyPicker: some View {
        if let preset {
            Label(preset.title, systemImage: "party.popper.fill")
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(Color.appText)
                .padding(.horizontal, 14)
                .frame(minHeight: 44)
                .background(Capsule().fill(Color.appRaised))
        } else if !parties.isEmpty {
            VStack(alignment: .leading, spacing: 8) {
                Text(t("At a party?")).font(.footnote.weight(.semibold)).foregroundStyle(Color.appSecondaryText)
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ChoiceChip(title: t("None"), selected: party == nil) { party = nil }
                        ForEach(parties) { p in
                            ChoiceChip(title: p.title, selected: party?.id == p.id) { party = p }
                        }
                    }
                }
            }
        }
    }

    /// Who is in the photos: opens the picker, and lists the people picked so far.
    private var tagRow: some View {
        Button { if !sharing { pickingTags = true } } label: {
            HStack(spacing: 12) {
                Image(systemName: "person.fill")
                    .foregroundStyle(Color.appAccent)
                    .frame(width: 24)
                VStack(alignment: .leading, spacing: 2) {
                    Text(t("Tag people")).font(.subheadline.weight(.semibold)).foregroundStyle(Color.appText)
                    if !tagged.isEmpty {
                        Text(Formatting.tagged(tagged.map(\.name)))
                            .font(.caption)
                            .foregroundStyle(Color.appSecondaryText)
                            .lineLimit(1)
                    }
                }
                Spacer()
                Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(Color.appSecondaryText)
            }
            .padding(.horizontal, 14)
            .frame(minHeight: 52)
            .background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(Color.appField))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }

    /// The parties you're going to or hosting, recent or coming up, soonest first.
    private func loadParties() async {
        let cutoff = Date().addingTimeInterval(-Self.recentParty)
        var all: [Event] = []
        for organising in [false, true] {
            if let events = try? await app.api.myEvents(organising: organising) { all += events }
        }
        var seen = Set<String>()
        parties = all
            .filter { $0.isPublished && (Formatting.date($0.startsAt) ?? cutoff) >= cutoff && seen.insert($0.id).inserted }
            .sorted { $0.startsAt < $1.startsAt }
            .map { PartyRef(id: $0.id, title: $0.title) }
    }

    private var emptyPicker: some View {
        VStack(spacing: 12) {
            Circle()
                .fill(Brand.gradient)
                .frame(width: 64, height: 64)
                .overlay { Image(systemName: "plus").font(.title.weight(.semibold)).foregroundStyle(.white) }
            Text(t("Share your night")).headingStyle(.headline2)
            Text(tn("Add up to {n} photo.", "Add up to {n} photos.", Self.maxPhotos)).secondaryStyle()
            HStack(spacing: 10) {
                PhotosPicker(selection: $picked, maxSelectionCount: Self.maxPhotos, matching: .images) {
                    Label(loadingPhotos ? t("Loading…") : t("Choose photos"), systemImage: "photo.on.rectangle")
                        .font(.body.weight(.bold))
                        .foregroundStyle(.white)
                        .padding(.horizontal, 20)
                        .frame(minHeight: 52)
                        .background(Capsule().fill(Brand.gradient))
                }
                if CameraPicker.isAvailable {
                    SecondaryButton(t("Camera"), systemImage: "camera", fullWidth: false) { showCamera = true }
                }
            }
            .padding(.top, 6)
        }
        .frame(maxWidth: .infinity)
        .padding(.horizontal, 24)
        .padding(.vertical, 32)
        .background(RoundedRectangle(cornerRadius: 24, style: .continuous).fill(Color.appField))
        .overlay(RoundedRectangle(cornerRadius: 24, style: .continuous).strokeBorder(Color.appDivider))
    }

    private var photoStrip: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 10) {
                ForEach(Array(photos.enumerated()), id: \.element.id) { index, photo in
                    Image(uiImage: photo.preview)
                        .resizable()
                        .scaledToFill()
                        .frame(width: 136, height: 170)
                        .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
                        .overlay(alignment: .topTrailing) {
                            if !sharing {
                                Button { withAnimation { photos.removeAll { $0.id == photo.id } } } label: {
                                    Image(systemName: "xmark")
                                        .font(.caption.weight(.bold))
                                        .foregroundStyle(.white)
                                        .frame(width: 28, height: 28)
                                        .background(.black.opacity(0.6), in: Circle())
                                }
                                .padding(6)
                                .accessibilityLabel(t("Remove photo {n}", ["n": index + 1]))
                            }
                        }
                }
                if photos.count < Self.maxPhotos && !sharing {
                    PhotosPicker(selection: $picked, maxSelectionCount: Self.maxPhotos - photos.count, matching: .images) {
                        addTile(t("Add more"), systemImage: "plus")
                    }
                    if CameraPicker.isAvailable {
                        Button { showCamera = true } label: { addTile(t("Camera"), systemImage: "camera") }
                    }
                }
            }
        }
    }

    private func addTile(_ title: String, systemImage: String) -> some View {
        VStack(spacing: 6) {
            Image(systemName: systemImage).font(.title3)
            Text(title).font(.caption.weight(.semibold))
        }
        .foregroundStyle(Color.appText)
        .frame(width: 104, height: 170)
        .background(RoundedRectangle(cornerRadius: 18, style: .continuous).fill(Color.appField))
    }

    private var shareBar: some View {
        VStack(spacing: 10) {
            if let progress {
                ProgressView(value: progress).tint(Color.appAccent)
            }
            PrimaryButton(sharing ? t("Sharing…") : t("Share"), busy: sharing, action: share)
                .disabled(photos.isEmpty && !sharing)
        }
        .padding(.horizontal, 20)
        .padding(.top, 12)
        .padding(.bottom, 8)
        .background(.bar)
    }

    /// Turns the picker's choices into photos, then clears it so the same photo can be picked again.
    private func load(_ items: [PhotosPickerItem]) async {
        guard !items.isEmpty else { return }
        loadingPhotos = true
        for item in items where photos.count < Self.maxPhotos {
            if let data = try? await item.loadTransferable(type: Data.self),
               let photo = await Task.detached(priority: .userInitiated, operation: { PickedPhoto.make(from: data) }).value {
                photos.append(photo)
            }
        }
        picked = []
        loadingPhotos = false
    }

    private func share() {
        guard !photos.isEmpty, !sharing else { return }
        error = nil
        progress = 0
        let toSend = photos
        Task {
            do {
                var ids: [String] = []
                for photo in toSend {
                    ids.append(try await app.api.uploadPhoto(photo.jpeg))
                    progress = Double(ids.count) / Double(toSend.count + 1)
                }
                var here: CLLocationCoordinate2D?
                if addLocation { here = await app.location.current() }
                let trimmedCaption = caption.trimmingCharacters(in: .whitespacesAndNewlines)
                let trimmedPlace = place.trimmingCharacters(in: .whitespacesAndNewlines)
                _ = try await app.api.createPost(NewPost(
                    uploadIds: ids,
                    caption: trimmedCaption.isEmpty ? nil : trimmedCaption,
                    eventId: party?.id,
                    lat: here?.latitude,
                    lng: here?.longitude,
                    placeName: trimmedPlace.isEmpty ? nil : trimmedPlace,
                    tagIds: tagged.isEmpty ? nil : tagged.map(\.id)
                ))
                app.analytics.capture("post_created", ["photos": ids.count, "tagged": tagged.count, "at_party": party != nil])
                photos = []
                tagged = []
                caption = ""
                place = ""
                app.show(t("Posted. It shows up for everyone once the photo is checked."))
                if preset != nil {
                    dismiss()
                } else {
                    party = nil
                }
                onPosted()
            } catch {
                self.error = error.userMessage
            }
            progress = nil
        }
    }
}
