package com.partynearme.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.partynearme.core.PartyNearMe
import com.partynearme.core.i18n.t
import com.partynearme.ui.LegalPage
import com.partynearme.ui.Navigator
import com.partynearme.ui.Platform
import com.partynearme.ui.Route
import com.partynearme.ui.WebPageState
import com.partynearme.ui.isAppNight

/** Where the privacy policy and terms open: on a screen of their own, inside the app. */
class LegalLinks(val privacy: () -> Unit, val terms: () -> Unit)

fun legalLinks(nav: Navigator) = LegalLinks(
    privacy = { nav.open(Route.Legal(LegalPage.Privacy)) },
    terms = { nav.open(Route.Legal(LegalPage.Terms)) },
)

/** The address the apps load: the public page, without its own title, in the app's light or dark. */
fun legalPageUrl(apiBaseUrl: String, page: LegalPage, night: Boolean): String =
    "${apiBaseUrl.trimEnd('/')}${page.path}?embed=1&theme=${if (night) "dark" else "light"}"

/**
 * The privacy policy or terms, read without leaving the app: the server's page (so it
 * can change without an app update) under the app's own back bar.
 */
@Composable
fun LegalScreen(app: PartyNearMe, platform: Platform, page: LegalPage, onBack: () -> Unit, modifier: Modifier = Modifier) {
    val title = if (page == LegalPage.Privacy) t("Privacy policy") else t("Terms")
    val url = legalPageUrl(app.config.apiBaseUrl, page, isAppNight(app))
    var state by remember(url) { mutableStateOf(WebPageState.Loading) }
    var attemptNo by remember { mutableIntStateOf(0) }
    Column(modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
        Row(
            Modifier.fillMaxWidth().height(60.dp).padding(horizontal = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            RoundIconButton(Icons.AutoMirrored.Filled.ArrowBack, t("Back"), onClick = onBack)
            Text(
                title,
                style = MaterialTheme.typography.titleMedium,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.weight(1f).padding(horizontal = 12.dp),
            )
        }
        Box(Modifier.weight(1f).fillMaxWidth()) {
            key(attemptNo) {
                platform.WebPage(url, Modifier.fillMaxSize()) { state = it }
            }
            when (state) {
                WebPageState.Loading -> CircularProgressIndicator(Modifier.align(Alignment.Center).size(28.dp), strokeWidth = 3.dp)
                WebPageState.Failed -> Box(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
                    EmptyState(Icons.Filled.Refresh, t("Can't connect right now"), action = t("Try again")) {
                        state = WebPageState.Loading
                        attemptNo++
                    }
                }
                WebPageState.Loaded -> Unit
            }
        }
    }
}
