package com.partynearme.core.model

import com.partynearme.core.i18n.t
import com.partynearme.core.i18n.tc
import kotlin.math.abs
import kotlin.math.roundToInt
import kotlin.time.Instant

/** Words and rules for party insights, the same on every platform (docs/host-insights.md). */
object InsightsText {
    fun timing(bucket: String): String = when (bucket) {
        "over_3_weeks" -> t("3+ weeks before")
        "1_3_weeks" -> t("1–3 weeks before")
        "2_7_days" -> t("2–7 days before")
        "1_2_days" -> t("The day before")
        "last_day" -> t("On the day")
        else -> bucket
    }

    fun source(source: String): String = when (source) {
        "invite" -> t("Invited in chat")
        "for_you" -> tc("insights", "For you")
        "nearby" -> t("Parties near them")
        "feed" -> t("Home feed")
        "profile" -> t("Your profile")
        "search" -> tc("insights", "Search")
        "saved" -> t("Their saved parties")
        else -> t("Link or elsewhere")
    }

    /** "78%". */
    fun percent(rate: Double): String = t("{n}%", "n" to (rate * 100).roundToInt())

    /** "+5 on your average", "2 below your average", or "Same as your average"; null with nothing to compare. */
    fun versusAverage(value: Int, average: Double?): String? {
        if (average == null) return null
        val diff = value - average
        if (abs(diff) < 0.5) return t("Same as your average")
        val n = abs(diff).roundToInt()
        return if (diff > 0) t("+{n} on your average", "n" to n) else t("{n} below your average", "n" to n)
    }

    private const val EARLY_MS = 30 * 60 * 1000L
    private const val DEFAULT_LENGTH_MS = 8 * 60 * 60 * 1000L

    /** Whether to offer "I'm here": going, not yet checked in, and the party is on. The server checks the distance. */
    fun canCheckIn(event: Event, myId: String?, nowMs: Long): Boolean {
        if (event.status != "published" || event.myRsvp != "going" || event.checkedInByMe || event.organiser.id == myId) {
            return false
        }
        val start = millis(event.startsAt) ?: return false
        val end = event.endsAt?.let { millis(it) } ?: (start + DEFAULT_LENGTH_MS)
        return nowMs >= start - EARLY_MS && nowMs <= end
    }

    private fun millis(iso: String): Long? = runCatching { Instant.parse(iso).toEpochMilliseconds() }.getOrNull()
}
