import SwiftUI

/// The quiet "Founding member" pill on a profile, the same as on Android and
/// the website: a gradient hairline with a small spark, so it reads as an
/// honour rather than an ad. Moderators give it by hand to people who helped
/// shape Meetbry early on.
struct FoundingBadge: View {
    var body: some View {
        HStack(spacing: 4) {
            Image(systemName: "sparkle").font(.caption2.weight(.bold)).foregroundStyle(Color.appAccent)
            Text("Founding member").font(.caption.weight(.semibold)).foregroundStyle(Color.appText)
        }
        .padding(.horizontal, 10)
        .padding(.vertical, 4)
        .overlay(Capsule().strokeBorder(Brand.gradient, lineWidth: 1))
        .accessibilityElement(children: .combine)
        .accessibilityHint("One of the people who helped shape Meetbry early on")
    }
}

/// What each feedback status means to the sender. Nothing here promises anything in return.
enum FeedbackStatus {
    static func label(_ status: String) -> String {
        switch status {
        case "planned": return String(localized: "Planned")
        case "shipped": return String(localized: "Shipped")
        default: return String(localized: "Received")
        }
    }

    static func hint(_ status: String) -> String {
        switch status {
        case "planned": return String(localized: "We're going to build this.")
        case "shipped": return String(localized: "You asked, we built it. It's in Meetbry now.")
        default: return String(localized: "Mateo reads every message.")
        }
    }
}
