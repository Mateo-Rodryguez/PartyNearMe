import SwiftUI

/// The first-run walkthrough: four cards over the real app, each switching to the tab
/// it talks about and pointing at that tab, so people learn where things are by
/// seeing them. `rawValue` is the name the step is counted under in analytics
/// (docs/analytics.md); never rename one. Android and the web have the same steps.
enum WalkthroughStep: String, CaseIterable {
    case map, rsvp, chat, share

    /// The tab shown behind the card, and the one the card points at.
    var tab: MainView.Tab {
        switch self {
        case .map, .rsvp: return .nearby
        case .chat: return .messages
        case .share: return .home
        }
    }

    var pointsAt: MainView.Tab { self == .share ? .post : tab }

    var icon: String {
        switch self {
        case .map: return "mappin.and.ellipse"
        case .rsvp: return "checkmark"
        case .chat: return "bubble.left.and.bubble.right.fill"
        case .share: return "plus"
        }
    }

    var title: String {
        switch self {
        case .map: return t("Find parties near you")
        case .rsvp: return t("Say you're going")
        case .chat: return t("Chat with friends and hosts")
        case .share: return t("Share the night")
        }
    }

    var body: String {
        switch self {
        case .map: return t("Nearby shows what's on around you, as a list or on the map. Filter by tonight, this weekend or the kind of party, then open one to see where it is and who's hosting.")
        case .rsvp: return t("On a party, say you're going or interested. For a private party, ask to join and the host lets you in. We'll remind you before it starts.")
        case .chat: return t("Messages is where you talk to friends and hosts, and where party invites arrive.")
        case .share: return t("Tap + to post photos from a party. Your friends see them on Home.")
        }
    }
}

/// Runs the walkthrough. Lives on AppModel so Settings can start it again.
@MainActor @Observable
final class Walkthrough {
    private(set) var step: WalkthroughStep?
    private var replay = false
    @ObservationIgnored var analytics: Analytics?

    func start(replay: Bool) {
        self.replay = replay
        analytics?.capture("walkthrough_shown", ["replay": replay])
        step = WalkthroughStep.allCases.first
    }

    func next() {
        guard let step else { return }
        let all = WalkthroughStep.allCases
        if let i = all.firstIndex(of: step), i + 1 < all.count {
            self.step = all[i + 1]
        } else {
            analytics?.capture("walkthrough_completed", ["replay": replay])
            end()
        }
    }

    func skip() {
        guard let step else { return }
        let number = (WalkthroughStep.allCases.firstIndex(of: step) ?? 0) + 1
        analytics?.capture("walkthrough_skipped", ["replay": replay, "step": step.rawValue, "step_number": number])
        end()
    }

    private func end() {
        step = nil
        AppPrefs.shared.walkthroughDone = true
    }
}

/// One walkthrough card over a dimmed tab, with a little arrow down to the tab it
/// talks about. Taps on the dimmed part do nothing; Skip ends it at any step.
struct WalkthroughCard: View {
    let step: WalkthroughStep
    let next: () -> Void
    let skip: () -> Void

    private static let tabs: [MainView.Tab] = [.home, .nearby, .post, .messages, .profile]

    var body: some View {
        let all = WalkthroughStep.allCases
        let index = all.firstIndex(of: step) ?? 0
        let last = index == all.count - 1
        GeometryReader { proxy in
            ZStack(alignment: .bottom) {
                Color.black.opacity(0.5)
                    .ignoresSafeArea(edges: .top)
                    .contentShape(Rectangle())
                    .onTapGesture {}
                    .accessibilityHidden(true)
                VStack(spacing: 0) {
                    VStack(alignment: .leading, spacing: 10) {
                        HStack(spacing: 12) {
                            Image(systemName: step.icon)
                                .font(.system(size: 20, weight: .bold))
                                .foregroundStyle(.white)
                                .frame(width: 44, height: 44)
                                .background(Circle().fill(Brand.gradient))
                                .accessibilityHidden(true)
                            Text(t("{n} of {total}", ["n": "\(index + 1)", "total": "\(all.count)"]).uppercased())
                                .font(.caption.weight(.bold))
                                .tracking(0.8)
                                .foregroundStyle(Color.appSecondaryText)
                        }
                        Text(step.title).font(.title3.weight(.bold)).foregroundStyle(Color.appText)
                        Text(step.body).font(.subheadline).foregroundStyle(Color.appSecondaryText)
                            .fixedSize(horizontal: false, vertical: true)
                        HStack(spacing: 6) {
                            ForEach(Array(all.enumerated()), id: \.offset) { i, _ in
                                Capsule()
                                    .fill(i <= index ? AnyShapeStyle(Brand.gradient) : AnyShapeStyle(Color.appDivider))
                                    .frame(width: i == index ? 20 : 6, height: 6)
                            }
                            Spacer()
                            if !last {
                                Button(t("Skip"), action: skip).foregroundStyle(Color.appSecondaryText)
                            }
                            PrimaryButton(last ? t("Let's go") : t("Next"), compact: true, action: next)
                        }
                        .padding(.top, 6)
                    }
                    .padding(20)
                    .background(RoundedRectangle(cornerRadius: 28, style: .continuous).fill(Color.appRaised))
                    .id(step)
                    .transition(.asymmetric(insertion: .move(edge: .trailing).combined(with: .opacity), removal: .opacity))
                    Arrow()
                        .fill(Color.appRaised)
                        .frame(width: 22, height: 11)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .offset(x: arrowX(width: proxy.size.width - 32))
                }
                .padding(.horizontal, 16)
                .padding(.bottom, 2)
            }
        }
        .animation(.snappy, value: step)
        .accessibilityElement(children: .contain)
        .accessibilityAddTraits(.isModal)
    }

    /// Lines the arrow up with the middle of the tab the card is about.
    private func arrowX(width: CGFloat) -> CGFloat {
        let i = CGFloat(Self.tabs.firstIndex(of: step.pointsAt) ?? 0)
        return (i + 0.5) / CGFloat(Self.tabs.count) * (width + 32) - 16 - 11
    }
}

private struct Arrow: Shape {
    func path(in rect: CGRect) -> Path {
        var path = Path()
        path.move(to: CGPoint(x: rect.minX, y: rect.minY))
        path.addLine(to: CGPoint(x: rect.maxX, y: rect.minY))
        path.addLine(to: CGPoint(x: rect.midX, y: rect.maxY))
        path.closeSubpath()
        return path
    }
}
