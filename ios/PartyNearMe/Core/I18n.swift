import Foundation

/// Translations, the same way as the Android app and the website. Text is written in
/// English right in the code, wrapped:
///
///     t("Saved")                                 → "Guardado"
///     t("Hi {name}", ["name": name])             → placeholders are filled in
///     tn("{n} guest", "{n} guests", count)       → plurals, by the language's own rules
///     tc("button", "Following")                  → the same English with another meaning
///
/// Each language is a JSON file (Translations/<code>.json) that maps the English to its
/// own, with { "one": …, "other": … } for plurals. Anything missing shows in English.
/// ios/scripts/check-i18n.mjs (iOS CI) fails when a language misses a text in the code.
///
/// Never interpolate "\(x)" inside t(): the text could not be found. Use a {placeholder}.
enum I18n {
    struct Language {
        let code: String
        let name: String
        var rightToLeft = false
    }

    /// The languages the app has, each named in itself.
    static let languages = [
        Language(code: "en", name: "English"),
        Language(code: "es", name: "Español"),
    ]

    /// The language showing now: "en", "es"...
    private(set) static var language = "en"
    /// For dates and numbers: the phone's region when it's the same language ("es-EC").
    private(set) static var locale = Locale(identifier: "en")
    private static var catalog: [String: Any] = [:]

    /// Loads the language iOS picked for the app: the one chosen in the phone's
    /// Settings > Meetbry > Language, else the first of the phone's languages the app has.
    static func start(bundle: Bundle = .main) {
        let picked = bundle.preferredLocalizations.first.map(base) ?? "en"
        let code = languages.contains { $0.code == picked } ? picked : "en"
        let tag = Locale.preferredLanguages.first { base($0) == code } ?? (code == "es" ? "es-419" : code)
        var entries: [String: Any] = [:]
        if code != "en", let url = bundle.url(forResource: code, withExtension: "json"),
           let data = try? Data(contentsOf: url),
           let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any] {
            entries = json
        }
        use(code, tag: tag, catalog: entries)
    }

    /// Switches language (used by start() and by tests).
    static func use(_ code: String, tag: String? = nil, catalog: [String: Any] = [:]) {
        language = code
        locale = Locale(identifier: tag ?? code)
        self.catalog = catalog
    }

    static func text(_ key: String) -> String? { catalog[key] as? String }

    static func plural(_ key: String, _ n: Int) -> String? {
        guard let forms = catalog[key] as? [String: String] else { return nil }
        return forms[pluralCategory(language, n)] ?? forms["other"]
    }

    /// "1,200" in English, "1200" or "12.000" in Spanish.
    static func number(_ n: Int) -> String { n.formatted(.number.locale(locale)) }

    /// One decimal at most: 2.3 → "2,3" in Spanish, 2.0 → "2".
    static func decimal(_ value: Double) -> String {
        value.formatted(.number.precision(.fractionLength(0...1)).locale(locale))
    }

    private static func base(_ tag: String) -> String {
        String(tag.lowercased().split(whereSeparator: { $0 == "-" || $0 == "_" }).first ?? "")
    }
}

/// CLDR plural categories for the languages the app has or may add.
func pluralCategory(_ language: String, _ n: Int) -> String {
    switch language {
    case "fr", "pt": return n == 0 || n == 1 ? "one" : "other"
    case "zh", "ja", "ko": return "other"
    case "ar":
        switch n {
        case 0: return "zero"
        case 1: return "one"
        case 2: return "two"
        default:
            switch n % 100 {
            case 3...10: return "few"
            case 11...99: return "many"
            default: return "other"
            }
        }
    default: return n == 1 ? "one" : "other"
    }
}

private func fill(_ text: String, _ vars: [String: Any]) -> String {
    vars.reduce(text) { out, item in out.replacingOccurrences(of: "{\(item.key)}", with: "\(item.value)") }
}

/// [text] (English) in the language showing now.
func t(_ text: String, _ vars: [String: Any] = [:]) -> String { fill(I18n.text(text) ?? text, vars) }

/// Text with a [context], for English that translates differently by meaning.
func tc(_ context: String, _ text: String, _ vars: [String: Any] = [:]) -> String {
    fill(I18n.text("\(context)|\(text)") ?? text, vars)
}

/// A count: `{n}` in [one] and [other] is the number, written the language's way (or as `vars["n"]` gives it).
func tn(_ one: String, _ other: String, _ n: Int, _ vars: [String: Any] = [:]) -> String {
    let all = vars.merging(["n": I18n.number(n)]) { mine, _ in mine }
    return fill(I18n.plural(other, n) ?? (n == 1 ? one : other), all)
}
