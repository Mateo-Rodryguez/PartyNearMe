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

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Invite link").font(.subheadline.weight(.semibold)).foregroundStyle(Color.appText)
            Text(explanation).font(.footnote).foregroundStyle(Color.appSecondaryText)
            if let token = event.shareToken {
                HStack(spacing: 10) {
                    ShareLink(item: AppConfig.inviteLink(token), subject: Text(event.title),
                              message: Text("\(event.title) on Meetbry")) {
                        Label("Share link", systemImage: "square.and.arrow.up")
                    }
                    .simultaneousGesture(TapGesture().onEnded {
                        app.interactions.share(eventId: event.id)
                        app.analytics.capture("link_shared", ["kind": "party"])
                    })
                    Button { showQR = true } label: { Label("QR code", systemImage: "qrcode") }
                }
                .font(.subheadline.weight(.semibold))
                HStack(spacing: 16) {
                    Button("Make a new link") { confirmNew = true }
                    Button("Turn off", role: .destructive) { confirmOff = true }
                }
                .font(.footnote.weight(.semibold))
                .disabled(busy)
            } else {
                Button("Turn the link on") { change(on: true) }
                    .font(.subheadline.weight(.semibold))
                    .disabled(busy)
            }
        }
        .buttonStyle(.borderless)
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(16)
        .background(RoundedRectangle(cornerRadius: 20, style: .continuous).fill(Color.appField))
        .sheet(isPresented: $showQR) {
            if let token = event.shareToken { QRSheet(title: event.title, link: AppConfig.inviteLink(token)) }
        }
        .confirmationDialog("Make a new link?", isPresented: $confirmNew, titleVisibility: .visible) {
            Button("Make a new link") { change(on: true) }
        } message: {
            Text("The current link and QR code stop working at once. Anyone you want to invite needs the new one.")
        }
        .confirmationDialog("Turn the link off?", isPresented: $confirmOff, titleVisibility: .visible) {
            Button("Turn off", role: .destructive) { change(on: false) }
        } message: {
            Text("The link and QR code stop working at once. Guests who already RSVP'd keep their place.")
        }
    }

    private var explanation: String {
        guard event.shareToken != nil else {
            return "The link is off. Nobody can open the party from an old link or QR code."
        }
        return "Anyone with this link sees the flyer: title, time, the rough area and how many are going. Never who's going"
            + (event.isPrivate ? " or the address." : ".")
    }

    private func change(on: Bool) {
        busy = true
        Task {
            do {
                onChange(try await app.api.setShareLink(event.id, on: on))
                app.show(on ? "New link made. Any old one no longer works." : "Link turned off")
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
                        .accessibilityLabel("QR code for the party's invite link")
                }
                Text("Scanning this opens the party's flyer. Turn the link off any time and this code stops working too.")
                    .font(.footnote)
                    .foregroundStyle(Color.appSecondaryText)
                    .multilineTextAlignment(.center)
            }
            .padding(24)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(AppBackground())
            .navigationTitle(title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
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
