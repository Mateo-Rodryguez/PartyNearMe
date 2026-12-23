import CoreImage.CIFilterBuiltins
import SwiftUI

/// The host's invite link: share it, show its QR code (for a flyer or a phone
/// held up at the door), swap it for a new one or turn it off. Whoever opens it
/// without an account sees only the flyer (docs/security.md).
struct InviteLinkCard: View {
    @Environment(AppModel.self) private var app
    let event: Event
    let onChange: (String?) -> Void

    @State private var showQR = false
    @State private var confirmNew = false
    @State private var confirmOff = false
    @State private var busy = false
    @State private var making = false
    /// The story picture or poster, ready for the share sheet.
    @State private var sharing: SharedFile?

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(t("Invite link")).font(.subheadline.weight(.semibold)).foregroundStyle(Color.appText)
            Text(explanation).font(.footnote).foregroundStyle(Color.appSecondaryText)
            if let token = event.shareToken {
                HStack(spacing: 10) {
                    ShareLink(item: AppConfig.inviteLink(token), subject: Text(event.title),
                              message: Text(t("{name} on Meetbry", ["name": event.title]))) {
                        Label(t("Share link"), systemImage: "square.and.arrow.up")
                    }
                    .simultaneousGesture(TapGesture().onEnded {
                        app.interactions.share(eventId: event.id)
                        app.analytics.capture("link_shared", ["kind": "party"])
                    })
                    Button { showQR = true } label: { Label(t("QR code"), systemImage: "qrcode") }
                }
                .font(.subheadline.weight(.semibold))
                HStack(spacing: 10) {
                    Button { make(.poster, token: token) } label: { Label(t("Poster to print"), systemImage: "printer") }
                    Button { make(.story, token: token) } label: { Label(t("Story picture"), systemImage: "photo") }
                }
                .font(.subheadline.weight(.semibold))
                .disabled(making)
                Link(t("Tips for getting guests"), destination: URL(string: "https://meetbry.com/hosts")!)
                    .font(.footnote.weight(.semibold))
                HStack(spacing: 16) {
                    Button(t("Make a new link")) { confirmNew = true }
                    Button(t("Turn off"), role: .destructive) { confirmOff = true }
                }
                .font(.footnote.weight(.semibold))
                .disabled(busy)
            } else {
                Button(t("Turn the link on")) { change(on: true) }
                    .font(.subheadline.weight(.semibold))
                    .disabled(busy)
            }
        }
        .buttonStyle(.borderless)
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(16)
        .background(RoundedRectangle(cornerRadius: 20, style: .continuous).fill(Color.appField))
        .sheet(item: $sharing) { file in ActivitySheet(items: [file.url]) }
        .sheet(isPresented: $showQR) {
            if let token = event.shareToken { QRSheet(title: event.title, link: AppConfig.inviteLink(token)) }
        }
        .confirmationDialog(t("Make a new link?"), isPresented: $confirmNew, titleVisibility: .visible) {
            Button(t("Make a new link")) { change(on: true) }
        } message: {
            Text(t("The current link and QR code stop working at once. Anyone you want to invite needs the new one."))
        }
        .confirmationDialog(t("Turn the link off?"), isPresented: $confirmOff, titleVisibility: .visible) {
            Button(t("Turn off"), role: .destructive) { change(on: false) }
        } message: {
            Text(t("The link and QR code stop working at once. Guests who already RSVP'd keep their place."))
        }
    }

    private var explanation: String {
        guard event.shareToken != nil else {
            return t("The link is off. Nobody can open the party from an old link or QR code.")
        }
        return event.isPrivate
            ? t("Anyone with this link sees the flyer: title, time, the rough area and how many are going. Never who's going or the address.")
            : t("Anyone with this link sees the flyer: title, time, where it is with directions, and how many are going. Never who's going.")
    }

    /// Draws the picture on the phone, then opens the share sheet with it. A story also
    /// copies the invite link, ready to paste into the story's Link sticker.
    private func make(_ kind: PartyMaterial.Kind, token: String) {
        making = true
        Task {
            let cover = await PartyMaterial.loadCover(event.coverUrl)
            let link = AppConfig.inviteLink(token)
            let file = PartyMaterial(kind: kind, event: event, link: link, cover: cover).render()
            making = false
            guard let file else { return app.show(t("Couldn't make the picture")) }
            if kind == .story {
                UIPasteboard.general.url = link
                app.show(t("Link copied. Add a Link sticker to your story and paste it."))
            }
            app.analytics.capture("host_material_made", ["kind": kind == .story ? "story" : "poster", "action": "shared"])
            sharing = SharedFile(url: file)
        }
    }

    private func change(on: Bool) {
        busy = true
        Task {
            do {
                onChange(try await app.api.setShareLink(event.id, on: on))
                app.show(on ? t("New link made. The old one no longer works.") : t("Link turned off"))
            } catch {
                app.show(error.userMessage)
            }
            busy = false
        }
    }
}

/// The invite link as a QR code: black on white whatever the theme, so every scanner reads it.
private struct QRSheet: View {
    let title: String
    let link: URL
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            VStack(spacing: 20) {
                if let image = Self.qrImage(link.absoluteString) {
                    Image(uiImage: image)
                        .interpolation(.none)
                        .resizable()
                        .scaledToFit()
                        .frame(width: 220, height: 220)
                        .padding(16)
                        .background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(.white))
                        .accessibilityLabel(t("QR code for the party's invite link"))
                }
                Text(t("Scanning this opens the party's flyer. Turn the link off any time and this code stops working too."))
                    .font(.footnote)
                    .foregroundStyle(Color.appSecondaryText)
                    .multilineTextAlignment(.center)
            }
            .padding(24)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(AppBackground())
            .navigationTitle(title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button(t("Done")) { dismiss() } } }
        }
        .presentationDetents([.medium, .large])
    }

    static func qrImage(_ text: String) -> UIImage? {
        let filter = CIFilter.qrCodeGenerator()
        filter.message = Data(text.utf8)
        filter.correctionLevel = "M"
        guard let output = filter.outputImage,
              let cg = CIContext().createCGImage(output, from: output.extent) else { return nil }
        return UIImage(cgImage: cg)
    }
}

/// A file for the share sheet, identified so `.sheet(item:)` can show it.
private struct SharedFile: Identifiable {
    let id = UUID()
    let url: URL
}
