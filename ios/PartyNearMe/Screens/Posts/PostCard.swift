import SwiftUI

/// One post: author, swipeable photos with rounded corners, likes, comments and caption.
/// Likes, saves and caption edits show at once and are put back if the server refuses.
struct PostCard: View {
    @Environment(AppModel.self) private var app
    @Binding var post: Post
    /// The post is gone: take it off the list (or leave the screen).
    var onDeleted: () -> Void = {}
    /// Feed only: hide the post and show fewer like it.
    var onNotInterested: (() -> Void)?

    @State private var bursts = 0
    /// Pinch to zoom on the photo, drawn here so it can grow past the card's rounded corners.
    @State private var zoom: CGFloat = 1
    @State private var zoomAnchor: UnitPoint = .center
    @State private var confirmDelete = false
    @State private var editingCaption = false
    @State private var showTags = false
    @State private var editingTags = false
    @State private var reporting: (ReportTarget, String)?

    private var isMine: Bool { post.author.id == app.myId }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            header
            ZStack(alignment: .topLeading) {
                PhotoPager(media: post.media, pending: !post.isVisible, bursts: bursts, zoom: $zoom, zoomAnchor: $zoomAnchor) {
                    guard post.isVisible else { return }
                    bursts += 1
                    if !post.likedByMe { setLiked(true) }
                }
                if let eventTitle = post.eventTitle {
                    Label(eventTitle, systemImage: "mappin.and.ellipse")
                        .font(.caption.weight(.semibold))
                        .lineLimit(1)
                        .foregroundStyle(.white)
                        .padding(.horizontal, 10)
                        .padding(.vertical, 6)
                        .background(.black.opacity(0.55), in: Capsule())
                        .padding(12)
                }
            }
            .clipShape(RoundedRectangle(cornerRadius: 24, style: .continuous))
            .scaleEffect(zoom, anchor: zoomAnchor)
            // Follows the fingers while pinching; springs back once they lift.
            .animation(.spring(response: 0.3, dampingFraction: 0.75), value: zoom == 1)
            .zIndex(zoom > 1 ? 1 : 0)
            .padding(.horizontal, 12)
            actions
            details
        }
        .padding(.bottom, 24)
        .zIndex(zoom > 1 ? 1 : 0)
        .alert(t("Delete this post?"), isPresented: $confirmDelete) {
            Button(t("Delete"), role: .destructive, action: delete)
            Button(t("Cancel"), role: .cancel) {}
        } message: {
            Text(t("It disappears for everyone."))
        }
        .sheet(isPresented: $editingCaption) {
            CaptionEditor(caption: post.caption ?? "") { saveCaption($0) }
        }
        .sheet(isPresented: $showTags) {
            TaggedPeopleSheet(post: $post)
        }
        .sheet(isPresented: $editingTags) {
            TagPeopleView(post: post) { updated in
                post = updated
                app.show(updated.tags.isEmpty ? t("Tags removed") : t("Tags saved"))
            }
        }
        .reportDialog($reporting, app: app)
    }

    private var header: some View {
        HStack(spacing: 10) {
            NavigationLink(value: Route.user(post.author.id)) {
                HStack(spacing: 10) {
                    Avatar(url: post.author.avatarUrl, name: post.author.name, size: 38)
                    VStack(alignment: .leading, spacing: 1) {
                        Text(post.author.name).font(.subheadline.weight(.semibold)).foregroundStyle(Color.appText)
                        let subtitle = [post.placeName, Formatting.timeAgo(post.createdAt)]
                            .compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " · ")
                        if !subtitle.isEmpty {
                            Text(subtitle).font(.caption).foregroundStyle(Color.appSecondaryText).lineLimit(1)
                        }
                    }
                }
            }
            .buttonStyle(.plain)
            Spacer()
            Menu {
                if isMine {
                    Button(post.caption?.isEmpty == false ? t("Edit caption") : t("Add caption"), systemImage: "pencil") {
                        editingCaption = true
                    }
                    Button(post.tags.isEmpty ? t("Tag people") : t("Edit tags"), systemImage: "person.crop.circle.badge.plus") {
                        editingTags = true
                    }
                    Button(t("Delete post"), systemImage: "trash", role: .destructive) { confirmDelete = true }
                } else {
                    if let onNotInterested {
                        Button(t("Not interested"), systemImage: "eye.slash", action: onNotInterested)
                    }
                    Button(t("Report"), systemImage: "exclamationmark.bubble") { reporting = (.post, post.id) }
                }
            } label: {
                Image(systemName: "ellipsis")
                    .font(.body.weight(.semibold))
                    .foregroundStyle(Color.appSecondaryText)
                    .frame(width: 44, height: 44)
            }
            .accessibilityLabel(t("More"))
        }
        .padding(.leading, 16)
        .padding(.trailing, 4)
        .padding(.bottom, 10)
    }

    private var actions: some View {
        HStack(spacing: 2) {
            Button { setLiked(!post.likedByMe) } label: {
                Image(systemName: post.likedByMe ? "heart.fill" : "heart")
                    .font(.system(size: 23))
                    .foregroundStyle(post.likedByMe ? Color.appAccent : Color.appText)
                    .contentTransition(.symbolEffect(.replace))
                    .frame(width: 44, height: 44)
            }
            .accessibilityLabel(post.likedByMe ? t("Unlike") : t("Like"))
            .sensoryFeedback(.impact(weight: .light), trigger: post.likedByMe) { _, liked in liked }

            NavigationLink(value: Route.comments(postId: post.id)) {
                Image(systemName: "bubble.right")
                    .font(.system(size: 21))
                    .foregroundStyle(Color.appText)
                    .frame(width: 44, height: 44)
            }
            .accessibilityLabel(t("Comments"))

            if let link = URL(string: "\(AppConfig.apiBase)/p/\(post.id)") {
                ShareLink(item: link, message: Text(t("{name} on Meetbry", ["name": post.author.name]))) {
                    Image(systemName: "paperplane")
                        .font(.system(size: 21))
                        .foregroundStyle(Color.appText)
                        .frame(width: 44, height: 44)
                }
                .simultaneousGesture(TapGesture().onEnded {
                    app.interactions.share(postId: post.id)
                    app.analytics.capture("link_shared", ["kind": "post"])
                })
                .accessibilityLabel(t("Share"))
            }

            if !(AppPrefs.shared.hideLikeCounts && !isMine) {
                Text(likesText)
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(post.likeCount == 0 ? Color.appSecondaryText : Color.appText)
                    .contentTransition(.numericText())
                    .padding(.leading, 4)
            }
            Spacer()
            Button { setSaved(!post.savedByMe) } label: {
                Image(systemName: post.savedByMe ? "bookmark.fill" : "bookmark")
                    .font(.system(size: 21))
                    .foregroundStyle(Color.appText)
                    .contentTransition(.symbolEffect(.replace))
                    .frame(width: 44, height: 44)
            }
            .accessibilityLabel(post.savedByMe ? t("Remove from saved") : t("Save"))
        }
        .disabled(!post.isVisible)
        .padding(.horizontal, 6)
    }

    @ViewBuilder private var details: some View {
        if !post.tags.isEmpty {
            Button { showTags = true } label: {
                Label(t("with {people}", ["people": Formatting.tagged(post.tags.map(\.name))]), systemImage: "person.fill")
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(Color.appText)
                    .lineLimit(1)
            }
            .padding(.horizontal, 16)
            .padding(.bottom, 4)
        }
        if let caption = post.caption, !caption.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            (Text(post.author.name).fontWeight(.semibold) + Text("  ") + Text(caption))
                .font(.subheadline)
                .foregroundStyle(Color.appText)
                .padding(.horizontal, 16)
        }
        if post.isVisible {
            NavigationLink(value: Route.comments(postId: post.id)) {
                Text(commentsText).font(.subheadline).foregroundStyle(Color.appSecondaryText)
            }
            .padding(.horizontal, 16)
            .padding(.top, 4)
        }
    }

    private var likesText: String {
        switch post.likeCount {
        case 0: t("Be the first to like this")
        default: tn("{n} like", "{n} likes", post.likeCount, ["n": Formatting.compactCount(post.likeCount)])
        }
    }

    private var commentsText: String {
        switch post.commentCount {
        case 0: t("Add a comment…")
        default: tn("View {n} comment", "View all {n} comments", post.commentCount)
        }
    }

    // MARK: Actions

    private func setLiked(_ liked: Bool) {
        let before = post
        withAnimation(.snappy) { post.setLiked(liked) }
        Task {
            do { try await app.api.setLiked(before.id, liked: liked) } catch {
                post.setLiked(!liked)
                app.show(error.userMessage)
            }
        }
    }

    private func setSaved(_ saved: Bool) {
        post.savedByMe = saved
        Task {
            do {
                try await app.api.setSaved(post.id, saved: saved)
                if saved { app.show(t("Saved. Find it under Saved on your profile.")) }
            } catch {
                post.savedByMe = !saved
                app.show(error.userMessage)
            }
        }
    }

    private func saveCaption(_ caption: String) {
        let before = post.caption
        post.caption = caption.isEmpty ? nil : caption
        Task {
            do {
                post = try await app.api.updateCaption(post.id, caption: caption)
            } catch {
                post.caption = before
                app.show(error.userMessage)
            }
        }
    }

    private func delete() {
        Task {
            do {
                try await app.api.deletePost(post.id)
                app.show(t("Post deleted"))
                onDeleted()
            } catch {
                app.show(error.userMessage)
            }
        }
    }
}

/// A post's photos, swiped sideways, with page dots and the heart that pops on a double tap.
private struct PhotoPager: View {
    let media: [Media]
    let pending: Bool
    let bursts: Int
    /// How far a pinch has zoomed the photo, and around which point; the card draws it.
    @Binding var zoom: CGFloat
    @Binding var zoomAnchor: UnitPoint
    let onDoubleTap: () -> Void

    @State private var page = 0
    @State private var heart: CGFloat = 0
    /// Pinch to zoom, Instagram style: the photo grows under the fingers and goes back on release.
    @GestureState private var pinch: CGFloat = 1

    var body: some View {
        let ratio = media.first?.aspectRatio ?? 1
        ZStack {
            Color.appRaised
            if pending || media.isEmpty {
                VStack(spacing: 10) {
                    ProgressView()
                    Text(t("Checking your photo. It appears for everyone once it's approved."))
                        .font(.subheadline)
                        .foregroundStyle(Color.appSecondaryText)
                        .multilineTextAlignment(.center)
                }
                .padding(32)
            } else {
                TabView(selection: $page) {
                    ForEach(Array(media.enumerated()), id: \.offset) { index, item in
                        RemoteImage(url: item.url(minWidth: 1080), blurHash: item.blurhash)
                            .accessibilityLabel(t("Photo {n} of {count}", ["n": index + 1, "count": media.count]))
                            .tag(index)
                    }
                }
                .tabViewStyle(.page(indexDisplayMode: .never))
                if media.count > 1 {
                    VStack {
                        Spacer()
                        HStack(spacing: 5) {
                            ForEach(0..<media.count, id: \.self) { index in
                                Circle().fill(.white.opacity(index == page ? 1 : 0.45)).frame(width: 6, height: 6)
                            }
                        }
                        .padding(.horizontal, 8)
                        .padding(.vertical, 5)
                        .background(.black.opacity(0.4), in: Capsule())
                        .padding(.bottom, 12)
                    }
                }
            }
            Image(systemName: "heart.fill")
                .font(.system(size: 96))
                .foregroundStyle(.white)
                .shadow(color: .black.opacity(0.25), radius: 12)
                .scaleEffect(heart)
                .opacity(Double(min(heart, 1)))
                .allowsHitTesting(false)
        }
        .aspectRatio(ratio, contentMode: .fit)
        .frame(maxWidth: .infinity)
        .contentShape(Rectangle())
        .onTapGesture(count: 2, perform: onDoubleTap)
        .simultaneousGesture(
            MagnifyGesture()
                .updating($pinch) { value, state, _ in state = min(max(value.magnification, 1), 4) }
                .onChanged { value in zoomAnchor = value.startAnchor }
        )
        .onChange(of: pinch) { _, now in zoom = now }
        .onChange(of: bursts) {
            heart = 0.4
            withAnimation(.spring(response: 0.35, dampingFraction: 0.5)) {
                heart = 1
            } completion: {
                withAnimation(.easeIn(duration: 0.18).delay(0.3)) { heart = 0 }
            }
        }
    }
}

/// Writes or changes a post's caption.
struct CaptionEditor: View {
    @Environment(\.dismiss) private var dismiss
    let original: String
    let onSave: (String) -> Void
    @State private var text: String

    init(caption: String, onSave: @escaping (String) -> Void) {
        original = caption
        self.onSave = onSave
        _text = State(initialValue: caption)
    }

    var body: some View {
        NavigationStack {
            TextField(t("Write a caption…"), text: $text, axis: .vertical)
                .lineLimit(3...10)
                .padding(16)
                .background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(Color.appField))
                .padding(20)
                .frame(maxHeight: .infinity, alignment: .top)
                .background(AppBackground())
                .navigationTitle(t("Edit caption"))
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) { Button(t("Cancel")) { dismiss() } }
                    ToolbarItem(placement: .confirmationAction) {
                        Button(t("Save")) {
                            onSave(String(text.trimmingCharacters(in: .whitespacesAndNewlines).prefix(2200)))
                            dismiss()
                        }
                        .disabled(text.trimmingCharacters(in: .whitespacesAndNewlines) == original)
                    }
                }
        }
        .presentationDetents([.medium])
    }
}

/// Who is tagged in a post, each opening their profile, and a way to take yourself off.
private struct TaggedPeopleSheet: View {
    @Environment(AppModel.self) private var app
    @Environment(\.dismiss) private var dismiss
    @Binding var post: Post

    var body: some View {
        NavigationStack {
            List {
                ForEach(post.tags) { person in
                    HStack(spacing: 12) {
                        Avatar(url: nil, name: person.name, size: 36)
                        VStack(alignment: .leading) {
                            Text(person.name).font(.subheadline.weight(.semibold))
                            if let username = person.username {
                                Text("@\(username)").font(.caption).foregroundStyle(Color.appSecondaryText)
                            }
                        }
                    }
                }
                .listRowBackground(Color.appField)
                if post.tags.contains(where: { $0.id == app.myId }) {
                    Button(t("Remove me from this post"), role: .destructive, action: untagMe)
                        .listRowBackground(Color.appField)
                }
            }
            .scrollContentBackground(.hidden)
            .background(AppBackground())
            .navigationTitle(t("In this photo"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button(t("Done")) { dismiss() } } }
        }
        .presentationDetents([.medium, .large])
    }

    private func untagMe() {
        let before = post.tags
        post.tags.removeAll { $0.id == app.myId }
        dismiss()
        Task {
            do {
                try await app.api.untagMe(post.id)
                app.show(t("You're no longer tagged"))
            } catch {
                post.tags = before
                app.show(error.userMessage)
            }
        }
    }
}
