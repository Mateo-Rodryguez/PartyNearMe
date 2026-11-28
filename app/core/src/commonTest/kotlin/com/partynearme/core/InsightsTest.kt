package com.partynearme.core

import com.partynearme.core.model.Event
import com.partynearme.core.model.Insights
import com.partynearme.core.model.InsightsText
import com.partynearme.core.model.Person
import kotlinx.serialization.json.Json
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlin.time.Instant

class InsightsTest {
    private val start = Instant.parse("2026-11-28T21:00:00Z").toEpochMilliseconds()
    private val min = 60_000L
    private fun party(myRsvp: String? = "going", endsAt: String? = null, checkedIn: Boolean = false) = Event(
        id = "e", organiser = Person("host"), title = "Party", startsAt = "2026-11-28T21:00:00Z", endsAt = endsAt,
        lat = 0.0, lng = 0.0, status = "published", goingCount = 1, interestedCount = 0, myRsvp = myRsvp,
        checkedInByMe = checkedIn, createdAt = "2026-11-01T00:00:00Z",
    )

    @Test
    fun comparesWithTheAverageInWholeGuests() {
        assertEquals("+5 on your average", InsightsText.versusAverage(12, 7.0))
        assertEquals("2 below your average", InsightsText.versusAverage(5, 7.4))
        assertEquals("Same as your average", InsightsText.versusAverage(7, 7.2))
        assertNull(InsightsText.versusAverage(7, null))
        assertEquals("78%", InsightsText.percent(0.775))
    }

    @Test
    fun offersImHereOnlyToGuestsGoingWhileThePartyIsOn() {
        assertTrue(InsightsText.canCheckIn(party(), "me", start - 20 * min))
        assertFalse(InsightsText.canCheckIn(party(), "me", start - 40 * min))
        assertTrue(InsightsText.canCheckIn(party(), "me", start + 7 * 60 * min))
        assertFalse(InsightsText.canCheckIn(party(), "me", start + 9 * 60 * min))
        assertFalse(InsightsText.canCheckIn(party(endsAt = "2026-11-28T22:00:00Z"), "me", start + 120 * min))
        assertFalse(InsightsText.canCheckIn(party(myRsvp = "interested"), "me", start))
        assertFalse(InsightsText.canCheckIn(party(checkedIn = true), "me", start))
        assertFalse(InsightsText.canCheckIn(party(), "host", start))
    }

    @Test
    fun readsInsightsWithoutTheDeeperSections() {
        val json = Json { ignoreUnknownKeys = true }
        val free = json.decodeFromString<Insights>(
            """{"tier":"free","pro_included":false,"started":false,"summary":{"going":3,"show_up_rate":null},"pro":null}""",
        )
        assertEquals(3, free.summary.going)
        assertNull(free.pro)
    }
}
