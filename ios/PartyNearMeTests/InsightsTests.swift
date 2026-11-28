import XCTest
@testable import PartyNearMe

final class InsightsTests: XCTestCase {
    private let start = Formatting.date("2026-11-28T21:00:00Z")!

    private func party(rsvp: String? = "going", endsAt: String? = nil, checkedIn: Bool = false) -> Event {
        var event = Event(id: "e", organiser: Person(id: "host"), title: "Party", startsAt: "2026-11-28T21:00:00Z",
                          endsAt: endsAt, lat: 0, lng: 0, myRsvp: rsvp, createdAt: "2026-11-01T00:00:00Z")
        event.checkedInByMe = checkedIn
        return event
    }

    func testComparesWithTheAverageInWholeGuests() {
        XCTAssertEqual(InsightsText.versusAverage(12, 7), "+5 on your average")
        XCTAssertEqual(InsightsText.versusAverage(5, 7.4), "2 below your average")
        XCTAssertEqual(InsightsText.versusAverage(7, 7.2), "Same as your average")
        XCTAssertNil(InsightsText.versusAverage(7, nil))
        XCTAssertEqual(InsightsText.percent(0.775), "78%")
    }

    func testOffersImHereOnlyToGuestsGoingWhileThePartyIsOn() {
        let min: TimeInterval = 60
        XCTAssertTrue(InsightsText.canCheckIn(party(), myId: "me", now: start.addingTimeInterval(-20 * min)))
        XCTAssertFalse(InsightsText.canCheckIn(party(), myId: "me", now: start.addingTimeInterval(-40 * min)))
        XCTAssertTrue(InsightsText.canCheckIn(party(), myId: "me", now: start.addingTimeInterval(7 * 60 * min)))
        XCTAssertFalse(InsightsText.canCheckIn(party(), myId: "me", now: start.addingTimeInterval(9 * 60 * min)))
        XCTAssertFalse(InsightsText.canCheckIn(party(endsAt: "2026-11-28T22:00:00Z"), myId: "me",
                                               now: start.addingTimeInterval(120 * min)))
        XCTAssertFalse(InsightsText.canCheckIn(party(rsvp: "interested"), myId: "me", now: start))
        XCTAssertFalse(InsightsText.canCheckIn(party(checkedIn: true), myId: "me", now: start))
        XCTAssertFalse(InsightsText.canCheckIn(party(), myId: "host", now: start))
    }

    @MainActor
    func testDecodesInsightsAndGuests() throws {
        let free = try JSON.decoder.decode(Insights.self, from: Data("""
        {"tier":"free","pro_included":false,"started":false,
         "summary":{"seen_by":1,"opened_by":2,"saves":0,"shares":0,"link_opens":0,"invites_sent":0,"going":3,
                    "interested":0,"requested":0,"checked_in":0,"show_up_rate":null},"pro":null}
        """.utf8))
        XCTAssertEqual(free.summary.going, 3)
        XCTAssertNil(free.summary.showUpRate)
        XCTAssertNil(free.pro)
        XCTAssertEqual(Demo.insights.pro?.sources.first?.source, "invite")

        let list = try JSON.decoder.decode(GuestList.self, from: Data("""
        {"requested":[],"going":[{"id":"a","username":"ana","display_name":"Ana","avatar_url":null,"checked_in":true},
                                 {"id":"b","username":"bo"}]}
        """.utf8))
        XCTAssertEqual(list.going.map(\.checkedIn), [true, false])
        XCTAssertEqual(list.going[0].name, "Ana")
    }
}
