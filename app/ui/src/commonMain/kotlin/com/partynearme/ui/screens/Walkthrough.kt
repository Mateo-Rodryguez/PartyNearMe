package com.partynearme.ui.screens

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Email
import androidx.compose.material.icons.filled.Place
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.partynearme.core.i18n.t
import com.partynearme.ui.Brand
import com.partynearme.ui.Overline
import com.partynearme.ui.Tab

/**
 * The first-run walkthrough: four cards over the real app, each switching to the tab
 * it talks about and lighting up that tab's button, so people learn where things are
 * by seeing them. [key] is the name the step is counted under in analytics
 * (docs/analytics.md); never rename one. The iPhone app and the web have the same steps.
 */
enum class WalkthroughStep(val key: String, val tab: Tab, val highlight: Tab) {
    Map("map", Tab.Nearby, Tab.Nearby),
    Rsvp("rsvp", Tab.Nearby, Tab.Nearby),
    Chat("chat", Tab.Chat, Tab.Chat),
    Share("share", Tab.Feed, Tab.Post),
    ;

    val icon: ImageVector
        get() = when (this) {
            Map -> Icons.Filled.Place
            Rsvp -> Icons.Filled.Check
            Chat -> Icons.Filled.Email
            Share -> Icons.Filled.Add
        }

    val title: String
        get() = when (this) {
            Map -> t("Find parties near you")
            Rsvp -> t("Say you're going")
            Chat -> t("Chat with friends and hosts")
            Share -> t("Share the night")
        }

    val body: String
        get() = when (this) {
            Map -> t("Nearby shows what's on around you. Filter by tonight, this weekend or the kind of party, then open one to see where it is and who's hosting.")
            Rsvp -> t("On a party, say you're going or interested. For a private party, ask to join and the host lets you in. We'll remind you before it starts.")
            Chat -> t("Messages is where you talk to friends and hosts, and where party invites arrive.")
            Share -> t("Tap + to post photos from a party. Your friends see them on Home.")
        }
}

/**
 * One walkthrough card at the bottom of the screen, over a dimmed app. Taps on the
 * dimmed part do nothing, so nothing opens by accident; Skip ends it at any step.
 */
@Composable
fun WalkthroughOverlay(step: WalkthroughStep, onNext: () -> Unit, onSkip: () -> Unit) {
    val steps = WalkthroughStep.entries
    val index = step.ordinal
    Box(
        Modifier.fillMaxSize().background(Color.Black.copy(alpha = 0.5f)).clickable(
            interactionSource = remember { MutableInteractionSource() },
            indication = null,
            onClick = {},
        ),
        contentAlignment = Alignment.BottomCenter,
    ) {
        Column(
            Modifier.padding(16.dp).fillMaxWidth().clip(RoundedCornerShape(28.dp))
                .background(MaterialTheme.colorScheme.surfaceContainer).padding(20.dp)
                .semantics { liveRegion = LiveRegionMode.Polite },
        ) {
            AnimatedContent(
                targetState = step,
                transitionSpec = { (slideInHorizontally { it / 4 } + fadeIn()) togetherWith fadeOut() },
                label = "walkthrough",
            ) { shown ->
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Box(Modifier.size(44.dp).clip(CircleShape).background(Brand.gradient), contentAlignment = Alignment.Center) {
                            Icon(shown.icon, null, Modifier.size(24.dp), tint = Color.White)
                        }
                        Spacer(Modifier.width(12.dp))
                        Text(
                            t("{n} of {total}", "n" to "${shown.ordinal + 1}", "total" to "${steps.size}").uppercase(),
                            style = Overline,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    Text(shown.title, style = MaterialTheme.typography.titleLarge)
                    Text(shown.body, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
            Row(Modifier.fillMaxWidth().padding(top = 16.dp), verticalAlignment = Alignment.CenterVertically) {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.weight(1f)) {
                    steps.forEach { s ->
                        Box(
                            Modifier.height(6.dp).width(if (s == step) 20.dp else 6.dp).clip(CircleShape)
                                .background(if (s.ordinal <= index) Brand.gradient else SolidBrush(MaterialTheme.colorScheme.surfaceContainerHighest)),
                        )
                    }
                }
                if (index < steps.lastIndex) TextButton(onClick = onSkip) { Text(t("Skip")) }
                Spacer(Modifier.width(8.dp))
                PrimaryButton(if (index < steps.lastIndex) t("Next") else t("Let's go"), onNext)
            }
        }
    }
}
