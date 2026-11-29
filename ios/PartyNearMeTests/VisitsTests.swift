import XCTest
@testable import PartyNearMe

@MainActor
final class VisitsTests: XCTestCase {
    private final class Box {
        var now = Date(timeIntervalSince1970: 1_800_000_000)
        var signedIn = false
        var sent: [Bool] = []
    }

    private func make(_ box: Box) -> Visits {
        Visits(signedIn: { box.signedIn }, clock: { box.now }) { box.sent.append($0) }
    }

    func testCountsOpeningTheAppOnce() async {
        let box = Box()
        box.signedIn = true
        let visits = make(box)
        await visits.foreground()
        await visits.foreground()
        XCTAssertEqual(box.sent, [true])
    }

    func testCountsAReturnAfterALongBreakButNotAQuickOne() async {
        let box = Box()
        let visits = make(box)
        await visits.foreground()
        visits.background()
        box.now += 5 * 60
        await visits.foreground()
        XCTAssertEqual(box.sent.count, 1)
        visits.background()
        box.now += Analytics.sessionGap + 1
        box.signedIn = true
        await visits.foreground()
        XCTAssertEqual(box.sent, [false, true])
    }

    func testNeverThrowsWhenSendingFails() async {
        struct Offline: Error {}
        let visits = Visits(signedIn: { false }) { _ in throw Offline() }
        await visits.foreground()
    }
}
