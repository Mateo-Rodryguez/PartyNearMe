import CoreImage.CIFilterBuiltins
import SwiftUI
import UIKit

/// A host's party pictures, drawn on the phone (nothing to pay for, nothing
/// leaves it until the host shares): a 1080×1920 story picture for Instagram
/// and friends, and a one-page A4 poster (PDF) with a big QR code. Android draws
/// the same in PartyCards.kt, the web in storyCard.ts and Poster.tsx.
struct PartyMaterial {
    enum Kind { case story, poster }

    let kind: Kind
    let title: String
    let time: String
    let host: String
    let link: URL
    let isPrivate: Bool
    let cover: UIImage?

    init(kind: Kind, event: Event, link: URL, cover: UIImage?) {
        self.kind = kind
        title = event.title
        time = Formatting.date(event.startsAt).map {
            $0.formatted(.dateTime.weekday(.abbreviated).day().month(.abbreviated).hour().minute())
        } ?? ""
        host = t("Hosted by {name}", ["name": event.organiser.name])
        self.link = link
        isPrivate = event.isPrivate
        self.cover = cover
    }

    /// The cover photo, if it loads; the card draws the party's gradient otherwise.
    static func loadCover(_ url: String?) async -> UIImage? {
        guard let url = url.flatMap(URL.init(string:)),
              let result = try? await URLSession.shared.data(from: url) else { return nil }
        return UIImage(data: result.0)
    }

    /// Draws the picture into a temporary file for the share sheet.
    @MainActor func render() -> URL? {
        let dir = FileManager.default.temporaryDirectory
        switch kind {
        case .story:
            let renderer = ImageRenderer(content: StoryCard(material: self))
            renderer.scale = 1
            guard let data = renderer.uiImage?.pngData() else { return nil }
            let url = dir.appendingPathComponent("meetbry-story.png")
            return (try? data.write(to: url)) != nil ? url : nil
        case .poster:
            let url = dir.appendingPathComponent("meetbry-poster.pdf")
            let renderer = ImageRenderer(content: PosterCard(material: self))
            var made = false
            renderer.render { size, draw in
                var box = CGRect(origin: .zero, size: size)
                guard let pdf = CGContext(url as CFURL, mediaBox: &box, nil) else { return }
                pdf.beginPDFPage(nil)
                draw(pdf)
                pdf.endPDFPage()
                pdf.closePDF()
                made = true
            }
            return made ? url : nil
        }
    }
}

private struct CoverBox: View {
    let material: PartyMaterial
    var body: some View {
        if let cover = material.cover {
            Image(uiImage: cover).resizable().scaledToFill()
        } else {
            LinearGradient(colors: PartyCovers.colors(for: material.title), startPoint: .topLeading, endPoint: .bottomTrailing)
        }
    }
}

/// The same gradients as the web's coverFor() and Android, picked by the party's name.
enum PartyCovers {
    private static let pairs: [(UInt32, UInt32)] = [
        (0xFF3D7F, 0x6D28D9), (0xFF8A3D, 0xDB2777), (0x06B6D4, 0x7C3AED), (0x8B5CF6, 0x1E1B4B), (0x22C55E, 0x0E7490),
    ]

    static func colors(for key: String) -> [Color] {
        var hash: Int32 = 0
        for unit in key.utf16 { hash = hash &* 31 &+ Int32(unit) }
        let pair = pairs[Int(hash & 0x7fffffff) % pairs.count]
        return [Color(hex: pair.0), Color(hex: pair.1)]
    }
}

/// 1080×1920 points, rendered at scale 1.
private struct StoryCard: View {
    let material: PartyMaterial

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            CoverBox(material: material)
                .frame(width: 920, height: 920)
                .clipShape(RoundedRectangle(cornerRadius: 56, style: .continuous))
                .padding(.top, 240)
            Text(material.title)
                .font(.system(size: 84, weight: .heavy))
                .lineLimit(3)
                .padding(.top, 64)
            Text(material.time)
                .font(.system(size: 46, weight: .semibold))
                .lineLimit(1)
                .padding(.top, 16)
            Text(material.host)
                .font(.system(size: 40, weight: .medium))
                .foregroundStyle(.white.opacity(0.82))
                .lineLimit(1)
                .padding(.top, 12)
            Spacer(minLength: 0)
            Text("\(material.isPrivate ? t("Tap the link to ask to join") : t("Tap the link to RSVP")) ↓")
                .font(.system(size: 42, weight: .bold))
                .foregroundStyle(Brand.pink)
                .lineLimit(1)
                .frame(maxWidth: .infinity, minHeight: 112)
                .background(Capsule().fill(.white))
            Text("Meetbry")
                .font(.system(size: 44, weight: .heavy))
                .foregroundStyle(.white.opacity(0.9))
                .frame(maxWidth: .infinity)
                .padding(.top, 60)
                .padding(.bottom, 96)
        }
        .foregroundStyle(.white)
        .padding(.horizontal, 80)
        .frame(width: 1080, height: 1920, alignment: .top)
        .background {
            LinearGradient(colors: [Brand.pink, Brand.violet], startPoint: .topLeading, endPoint: .bottomTrailing)
                .overlay(Color(hex: 0x0B0A10).opacity(0.35))
        }
        .environment(\.colorScheme, .dark)
    }
}

/// A4 in PDF points (595×842), black on white paper.
private struct PosterCard: View {
    let material: PartyMaterial

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            CoverBox(material: material)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .clipShape(RoundedRectangle(cornerRadius: 17, style: .continuous))
            Text((material.isPrivate ? t("Private party") : t("You're invited")).uppercased())
                .font(.system(size: 10, weight: .bold))
                .kerning(1.2)
                .foregroundStyle(Brand.pink)
                .padding(.top, 12)
            Text(material.title)
                .font(.system(size: 34, weight: .heavy))
                .lineLimit(3)
            Text(material.time).font(.system(size: 16, weight: .semibold))
            Text(material.host).font(.system(size: 12)).foregroundStyle(Color(hex: 0x555555))
            HStack(alignment: .center, spacing: 20) {
                if let qr = Self.qr(material.link.absoluteString) {
                    Image(uiImage: qr)
                        .interpolation(.none)
                        .resizable()
                        .frame(width: 156, height: 156)
                        .padding(10)
                        .background(.white)
                }
                VStack(alignment: .leading, spacing: 6) {
                    Text(material.isPrivate ? t("Scan to ask to join") : t("Scan to RSVP"))
                        .font(.system(size: 22, weight: .heavy))
                    Text(t("Point your phone camera at the code. No app needed."))
                        .font(.system(size: 11))
                    Text(material.link.absoluteString.replacingOccurrences(of: "https://", with: ""))
                        .font(.system(size: 9))
                        .foregroundStyle(Color(hex: 0x555555))
                }
            }
            .padding(.top, 10)
            Text("Meetbry")
                .font(.system(size: 14, weight: .heavy))
                .frame(maxWidth: .infinity)
                .padding(.top, 12)
        }
        .foregroundStyle(Color(hex: 0x111111))
        .padding(34)
        .frame(width: 595, height: 842)
        .background(.white)
        .environment(\.colorScheme, .light)
    }

    static func qr(_ text: String) -> UIImage? {
        let filter = CIFilter.qrCodeGenerator()
        filter.message = Data(text.utf8)
        filter.correctionLevel = "M"
        guard let output = filter.outputImage,
              let cg = CIContext().createCGImage(output, from: output.extent) else { return nil }
        return UIImage(cgImage: cg)
    }
}

/// The system share sheet for a file (Instagram, WhatsApp, Print, Save to Files...).
struct ActivitySheet: UIViewControllerRepresentable {
    let items: [Any]

    func makeUIViewController(context: Context) -> UIActivityViewController {
        UIActivityViewController(activityItems: items, applicationActivities: nil)
    }

    func updateUIViewController(_ controller: UIActivityViewController, context: Context) {}
}
