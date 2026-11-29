package com.partynearme.core

import com.partynearme.core.analytics.Analytics
import com.partynearme.core.analytics.Visits
import kotlinx.coroutines.test.runTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.time.Duration
import kotlin.time.Duration.Companion.minutes
import kotlin.time.Duration.Companion.seconds
import kotlin.time.Instant

class VisitsTest {
    private val sent = mutableListOf<Boolean>()
    private var signedIn = false
    private var now = Instant.parse("2026-11-29T20:00:00Z")
    private fun later(by: Duration) { now += by }
    private val visits = Visits(send = { sent += it }, signedIn = { signedIn }, clock = { now })

    @Test
    fun countsOpeningTheAppOnce() = runTest {
        signedIn = true
        visits.foreground()
        visits.foreground()
        assertEquals(listOf(true), sent)
    }

    @Test
    fun countsAReturnAfterALongBreakButNotAQuickOne() = runTest {
        visits.foreground()
        visits.background()
        later(5.minutes)
        visits.foreground()
        assertEquals(1, sent.size)
        visits.background()
        later(Analytics.SESSION_GAP + 1.seconds)
        signedIn = true
        visits.foreground()
        assertEquals(listOf(false, true), sent)
    }

    @Test
    fun neverThrowsWhenSendingFails() = runTest {
        Visits(send = { error("offline") }, signedIn = { false }, clock = { now }).foreground()
    }
}
