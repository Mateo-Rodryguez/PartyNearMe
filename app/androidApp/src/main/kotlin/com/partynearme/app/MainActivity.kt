package com.partynearme.app

import android.content.Intent
import android.graphics.Color
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import com.partynearme.ui.App
import com.partynearme.ui.ExitConfirmDialog
import com.partynearme.ui.PartyTheme
import com.partynearme.ui.isAppNight
import com.partynearme.ui.Route
import com.partynearme.ui.Tab
import com.partynearme.ui.openLink
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    private val app get() = application as PartyApp
    /** The screenshot demo is a test run on a CI emulator, not someone visiting. */
    private var countsVisits = true

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // Again here: a language picked in Settings restarts the activity, not the app.
        Languages.apply(this)
        // The app follows the system's light or dark setting, and so do the bar icons.
        enableEdgeToEdge()
        val demo = Demo.setUp(intent)
        countsVisits = demo == null
        val core = demo?.core ?: app.core
        val platform = demo?.platform ?: AndroidPlatform(this)
        val nav = demo?.navigator ?: app.navigator
        if (demo == null && savedInstanceState == null) {
            openFromNotification(intent)
            openLink(intent)
        }
        setContent {
            // A theme picked in settings can differ from the phone's, so the bar icons follow the app's.
            val dark = isAppNight(core)
            LaunchedEffect(dark) {
                val style = if (dark) {
                    SystemBarStyle.dark(Color.TRANSPARENT)
                } else {
                    SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT)
                }
                enableEdgeToEdge(statusBarStyle = style, navigationBarStyle = style)
            }
            // Back walks back through screens and tabs. Once it would close the app, it asks
            // first, so a stray swipe on Home doesn't throw you out.
            var askExit by remember { mutableStateOf(false) }
            BackHandler(enabled = nav.canGoBack) { nav.back() }
            BackHandler(enabled = !nav.canGoBack) {
                askExit = true
                core.analytics.track("exit_prompt_shown")
            }
            App(core, platform, nav)
            if (askExit) {
                PartyTheme(night = dark) {
                    ExitConfirmDialog(
                        onExit = {
                            askExit = false
                            core.analytics.track("exit_confirmed")
                            finish()
                        },
                        onStay = { askExit = false },
                    )
                }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        openFromNotification(intent)
        openLink(intent)
    }

    override fun onResume() {
        super.onResume()
        // Back from the sign-in browser without its address (onNewIntent comes first): the user closed it.
        if (AuthRedirect.isWaiting) window.decorView.postDelayed({ AuthRedirect.abandoned() }, 1_500)
    }

    /** partynearme:// links: Google sign-in coming back, or a shared party or post to open. */
    private fun openLink(intent: Intent) {
        val url = intent.dataString ?: return
        if (url.startsWith("partynearme://auth-callback")) {
            AuthRedirect.arrived(url)
        } else {
            // A shared party or post bringing someone into the app: word of mouth at work.
            val kind = when (Regex("/(party|post|e|p)/").find(url.replace("://", ":///"))?.groupValues?.get(1)) {
                "party", "e" -> "party"
                "post", "p" -> "post"
                else -> "other"
            }
            app.core.analytics.track("link_opened", mapOf("kind" to kind))
            app.navigator.openLink(url)
        }
        intent.data = null
    }

    /** A tapped notification carries what it was about; open that screen. */
    private fun openFromNotification(intent: Intent) {
        val nav = app.navigator
        intent.getStringExtra("type")?.let { app.core.analytics.track("notification_opened", mapOf("type" to it)) }
        when (intent.getStringExtra("type")) {
            "message" -> intent.getStringExtra("conversation_id")?.let {
                nav.select(Tab.Chat)
                nav.open(Route.Chat(it, "Chat"))
            }
            "comment" -> intent.getStringExtra("post_id")?.let {
                nav.select(Tab.Feed)
                nav.open(Route.Comments(it))
            }
            "tag" -> intent.getStringExtra("post_id")?.let {
                nav.select(Tab.Feed)
                nav.open(Route.Post(it))
            }
            "rsvp", "event_reminder", "event_cancelled" -> intent.getStringExtra("event_id")?.let {
                nav.select(Tab.Nearby)
                nav.open(Route.Event(it))
            }
        }
        intent.removeExtra("type")
    }

    override fun onStart() {
        super.onStart()
        app.scope.launch { app.core.analytics.foreground() }
        if (countsVisits) app.scope.launch { app.core.visits.foreground() }
    }

    override fun onStop() {
        super.onStop()
        app.core.visits.background()
        // Send what the user looked at before the app goes to the background; analytics
        // also records how long the app was open and the screen it was left on.
        app.scope.launch { app.core.interactions.flush(); app.core.analytics.background() }
    }
}
