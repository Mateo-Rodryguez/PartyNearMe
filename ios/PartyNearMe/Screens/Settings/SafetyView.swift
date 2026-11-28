import SwiftUI

/// Settings > How we keep you safe. Only what the code enforces goes here
/// (docs/security.md); Android and the website say the same.
struct SafetyView: View {
    static var points: [(icon: String, title: String, body: String)] { [
        ("location", t("Your location stays yours"),
         t("Your location is used to find parties near you. It isn't saved to your profile or shown to anyone, and there's no live location sharing. A photo you post carries only the area, never the exact spot.")),
        ("lock", t("The door stays private"),
         t("For a private party, only the host and the guests they approve see the exact place. Everyone else sees the area, to about a kilometre.")),
        ("person.2", t("Who's going stays private"),
         t("People without an account never see who's going. On Meetbry, only friends (people who follow each other) see that you're going, unless you change it in Settings.")),
        ("link", t("Links the host controls"),
         t("A party's invite link and its QR code can be turned off or replaced by the host at any time. Old links stop working at once.")),
        ("hand.raised", t("Blocking cuts every tie"),
         t("When you block someone, they stop following you, come off your parties' guest lists, and can't RSVP to your parties, follow you or message you. They aren't told.")),
        ("shield", t("Reports reach real people"),
         t("Report a post, comment, party, message or person from its menu, and our moderators review it. Photos and captions are checked before anyone sees them.")),
    ] }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                Text(t("Meetbry is for meeting people at parties, not for finding people who don't want to be found. This is what we do about it."))
                    .foregroundStyle(Color.appText)
                ForEach(Self.points, id: \.title) { point in
                    HStack(alignment: .top, spacing: 14) {
                        Image(systemName: point.icon)
                            .font(.system(size: 17, weight: .semibold))
                            .foregroundStyle(Color.appAccent)
                            .frame(width: 40, height: 40)
                            .background(Circle().fill(Color.appAccent.opacity(0.15)))
                            .accessibilityHidden(true)
                        VStack(alignment: .leading, spacing: 4) {
                            Text(point.title).font(.subheadline.weight(.semibold)).foregroundStyle(Color.appText)
                            Text(point.body).font(.subheadline).foregroundStyle(Color.appSecondaryText)
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(16)
                    .background(RoundedRectangle(cornerRadius: 20, style: .continuous).fill(Color.appField))
                    .accessibilityElement(children: .combine)
                }
                Label(t("If you're ever in danger, call 999 in the UK, or your local emergency number."),
                      systemImage: "exclamationmark.triangle.fill")
                    .font(.subheadline)
                    .foregroundStyle(Color.appText)
                    .padding(.vertical, 8)
            }
            .padding(20)
        }
        .background(AppBackground())
        .navigationTitle(t("How we keep you safe"))
        .navigationBarTitleDisplayMode(.inline)
    }
}
