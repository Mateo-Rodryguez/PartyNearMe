import XCTest
@testable import PartyNearMe

final class I18nTests: XCTestCase {
    override func tearDown() {
        I18n.use("en")
        super.tearDown()
    }

    func testEnglishIsTheTextInTheCode() {
        I18n.use("en")
        XCTAssertEqual(t("Saved"), "Saved")
        XCTAssertEqual(t("Hi {name}", ["name": "Sam"]), "Hi Sam")
        XCTAssertEqual(tn("{n} guest", "{n} guests", 1), "1 guest")
        XCTAssertEqual(tn("{n} guest", "{n} guests", 1200), "1,200 guests")
    }

    func testSpanishFromTheCatalog() {
        I18n.use("es", tag: "es-EC", catalog: [
            "Saved": "Guardado",
            "{n} guests": ["one": "{n} invitado", "other": "{n} invitados"],
            "button|Following": "Siguiendo",
        ])
        XCTAssertEqual(t("Saved"), "Guardado")
        XCTAssertEqual(t("Not translated yet"), "Not translated yet")
        XCTAssertEqual(tn("{n} guest", "{n} guests", 1), "1 invitado")
        XCTAssertEqual(tn("{n} guest", "{n} guests", 3), "3 invitados")
        XCTAssertEqual(tc("button", "Following"), "Siguiendo")
        XCTAssertEqual(I18n.decimal(2.3), "2,3")
        XCTAssertEqual(Formatting.distance(2300, miles: false), "2,3 km away")
    }

    func testShippedSpanishLoads() throws {
        let url = try XCTUnwrap(Bundle(for: AppModel.self).url(forResource: "es", withExtension: "json")
            ?? Bundle.main.url(forResource: "es", withExtension: "json"))
        let catalog = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(contentsOf: url)) as? [String: Any])
        I18n.use("es", catalog: catalog)
        XCTAssertEqual(t("Saved"), "Guardado")
    }

    func testPluralRules() {
        XCTAssertEqual(pluralCategory("en", 1), "one")
        XCTAssertEqual(pluralCategory("es", 0), "other")
        XCTAssertEqual(pluralCategory("fr", 0), "one")
        XCTAssertEqual(pluralCategory("zh", 1), "other")
        XCTAssertEqual(pluralCategory("ar", 2), "two")
        XCTAssertEqual(pluralCategory("ar", 105), "few")
    }
}
