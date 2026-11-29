package com.partynearme.core.analytics

import kotlin.time.Clock
import kotlin.time.Instant

/**
 * Counts visits to the app: opening it, or coming back to it after 30+
 * minutes away (docs/analytics.md, "Visits"). Each one adds 1 to a daily count
 * per platform on our server, and that is all that is sent: the platform and
 * whether someone is signed in. No id of any kind and nothing stored on the
 * phone, so it runs whatever "Share usage stats" says and also counts people
 * who never sign in, which the usage stats can't.
 */
class Visits(
    /** Sends one visit; failures are the caller's to swallow. */
    private val send: suspend (signedIn: Boolean) -> Unit,
    private val signedIn: () -> Boolean,
    private val clock: () -> Instant = { Clock.System.now() },
) {
    private var counted = false
    private var backgroundedAt: Instant? = null

    /** The app came to the front: the first time, or after a long break, is a visit. */
    suspend fun foreground() {
        val now = clock()
        val away = backgroundedAt?.let { now - it }
        backgroundedAt = null
        if (counted && (away == null || away <= Analytics.SESSION_GAP)) return
        counted = true
        runCatching { send(signedIn()) }
    }

    /** The app went to the back. */
    fun background() {
        if (backgroundedAt == null) backgroundedAt = clock()
    }
}
