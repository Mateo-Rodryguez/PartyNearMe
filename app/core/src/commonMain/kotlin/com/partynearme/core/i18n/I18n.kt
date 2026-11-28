package com.partynearme.core.i18n

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonPrimitive

/**
 * Translations, the same way as the website (web/src/lib/i18n). Text is written in
 * English right in the code, wrapped:
 *
 *   t("Saved")                              → "Guardado"
 *   t("Hi {name}", "name" to name)          → placeholders are filled in
 *   tn("{n} guest", "{n} guests", count)    → plurals, by the language's own rules
 *   tc("tab", "Post")                       → the same English with another meaning
 *
 * Each language is a JSON file (androidApp/src/main/assets/i18n/<code>.json) that
 * maps the English to its own, with { "one": …, "other": … } for plurals. Anything
 * missing shows in English. app/scripts/check-i18n.mjs (Android CI) fails when a
 * language misses a text used in the code.
 *
 * Never build the English with "$x" templates inside t(): the template can't be
 * found in the file. Use a {placeholder}.
 */
object I18n {
    class Language(val code: String, val name: String, val rightToLeft: Boolean = false)

    /** The languages the app has, each named in itself. */
    val languages = listOf(
        Language("en", "English"),
        Language("es", "Español"),
    )

    /** The language showing now: "en", "es"... */
    var language: String = "en"
        private set

    /** The full tag for dates and numbers, e.g. "es-EC" when the phone is set to Ecuador. */
    var tag: String = "en"
        private set

    private var catalog: Map<String, Entry> = emptyMap()

    private sealed interface Entry {
        class Text(val value: String) : Entry
        class Plural(val forms: Map<String, String>) : Entry
    }

    /** The first of the phone's languages (BCP 47 tags, best first) that the app has, else English. */
    fun pick(preferred: List<String>): Pair<String, String> {
        for (tag in preferred) {
            val base = tag.lowercase().split('-', '_').first()
            if (languages.any { it.code == base }) return base to tag
        }
        return "en" to (preferred.firstOrNull()?.takeIf { it.lowercase().startsWith("en") } ?: "en")
    }

    /** Switches to [language], with its translations as JSON (null for English). */
    fun use(language: String, tag: String = language, json: String? = null) {
        this.language = language
        this.tag = tag
        catalog = json?.let(::parse) ?: emptyMap()
    }

    internal fun text(key: String): String? = (catalog[key] as? Entry.Text)?.value

    internal fun plural(key: String, n: Long): String? =
        (catalog[key] as? Entry.Plural)?.forms?.let { it[pluralCategory(language, n)] ?: it["other"] }

    /** Decimal comma or point, as the language writes "2,3 km" or "2.3 km". */
    val decimalSeparator: Char get() = if (language in setOf("es", "fr", "it", "pt", "de")) ',' else '.'

    /** Thousands grouping: "1,200" in English, "1.200" in Spanish. */
    fun number(n: Long): String {
        val digits = kotlin.math.abs(n).toString()
        if (digits.length <= 3 || language == "es" && digits.length == 4) return n.toString()
        val sep = if (decimalSeparator == ',') '.' else ','
        val grouped = digits.reversed().chunked(3).joinToString(sep.toString()).reversed()
        return if (n < 0) "-$grouped" else grouped
    }

    /** One decimal at most: 2.3 → "2,3" in Spanish. */
    fun decimal(value: Double): String {
        val tenths = kotlin.math.round(value * 10).toLong()
        val whole = number(tenths / 10)
        val rest = kotlin.math.abs(tenths % 10)
        return if (rest == 0L) whole else "$whole$decimalSeparator$rest"
    }

    private fun parse(json: String): Map<String, Entry> =
        Json.parseToJsonElement(json).let { it as JsonObject }.mapValues { (_, value) ->
            when (value) {
                is JsonPrimitive -> Entry.Text(value.content)
                is JsonObject -> Entry.Plural(value.mapValues { it.value.jsonPrimitive.content })
                else -> Entry.Text("")
            }
        }
}

/**
 * CLDR plural categories for the languages the app has or may add. English and
 * Spanish use one/other; French and Portuguese count 0 as "one"; Chinese has no
 * plural; Arabic has six forms.
 */
fun pluralCategory(language: String, n: Long): String = when (language) {
    "fr", "pt" -> if (n == 0L || n == 1L) "one" else "other"
    "zh", "ja", "ko" -> "other"
    "ar" -> when {
        n == 0L -> "zero"
        n == 1L -> "one"
        n == 2L -> "two"
        n % 100 in 3..10 -> "few"
        n % 100 in 11..99 -> "many"
        else -> "other"
    }
    else -> if (n == 1L) "one" else "other"
}

private fun fill(text: String, vars: Array<out Pair<String, Any?>>): String {
    if (vars.isEmpty()) return text
    var out = text
    for ((name, value) in vars) out = out.replace("{$name}", value?.toString() ?: "")
    return out
}

/** [text] (English) in the language showing now. */
fun t(text: String, vararg vars: Pair<String, Any?>): String = fill(I18n.text(text) ?: text, vars)

/** Text with a [context], for English that translates differently by meaning. */
fun tc(context: String, text: String, vararg vars: Pair<String, Any?>): String =
    fill(I18n.text("$context|$text") ?: text, vars)

/** A count: `{n}` in [one] and [other] is the number, written the language's way. */
fun tn(one: String, other: String, n: Int, vararg vars: Pair<String, Any?>): String = tn(one, other, n.toLong(), *vars)

fun tn(one: String, other: String, n: Long, vararg vars: Pair<String, Any?>): String {
    val all = arrayOf("n" to I18n.number(n), *vars)
    return fill(I18n.plural(other, n) ?: if (n == 1L) one else other, all)
}
