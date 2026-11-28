package com.partynearme.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.unit.dp
import com.partynearme.core.i18n.t
import com.partynearme.ui.Ui

/**
 * The protections Meetbry actually has, in plain words. Only what the code
 * enforces goes here (docs/security.md); the website and the iPhone app say
 * the same.
 */
fun safetyPoints(): List<Pair<String, String>> = listOf(
    t("Your location stays yours") to
        t("Your location is used to find parties near you. It isn't saved to your profile or shown to anyone, and there's no live location sharing. A photo you post carries only the area, never the exact spot."),
    t("The door stays private") to
        t("For a private party, only the host and the guests they approve see the exact place. Everyone else sees the area, to about a kilometre."),
    t("Who's going stays private") to
        t("People without an account never see who's going. On Meetbry, only friends (people who follow each other) see that you're going, unless you change it in Settings."),
    t("Links the host controls") to
        t("A party's invite link and its QR code can be turned off or replaced by the host at any time. Old links stop working at once."),
    t("Blocking cuts every tie") to
        t("When you block someone, they stop following you, come off your parties' guest lists, and can't RSVP to your parties, follow you or message you. They aren't told."),
    t("Reports reach real people") to
        t("Report a post, comment, party, message or person from its menu, and our moderators review it. Photos and captions are checked before anyone sees them."),
)

@Composable
fun SafetyScreen(ui: Ui) {
    val icons: List<ImageVector> = listOf(
        Icons.Filled.LocationOn, Icons.Filled.Lock, Icons.Filled.Person, Icons.Filled.Share, PartyIcons.Block, PartyIcons.Shield,
    )
    Column(Modifier.fillMaxSize()) {
        BackBar(ui, t("How we keep you safe"))
        Column(
            Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 20.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text(
                t("Meetbry is for meeting people at parties, not for finding people who don't want to be found. This is what we do about it."),
                style = MaterialTheme.typography.bodyLarge,
            )
            safetyPoints().forEachIndexed { i, (title, body) ->
                Row(
                    Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(MaterialTheme.colorScheme.surfaceContainer)
                        .padding(16.dp),
                    horizontalArrangement = Arrangement.spacedBy(14.dp),
                ) {
                    Box(
                        Modifier.size(40.dp).clip(CircleShape).background(MaterialTheme.colorScheme.primary.copy(alpha = 0.15f)),
                        contentAlignment = Alignment.Center,
                    ) {
                        Icon(icons[i], null, tint = MaterialTheme.colorScheme.primary)
                    }
                    Column(Modifier.weight(1f)) {
                        Text(title, style = MaterialTheme.typography.titleSmall)
                        Text(body, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }
            Row(Modifier.padding(vertical = 8.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Icon(Icons.Filled.Warning, null, tint = MaterialTheme.colorScheme.error)
                Text(
                    t("If you're ever in danger, call 999 in the UK, or your local emergency number."),
                    style = MaterialTheme.typography.bodyMedium,
                )
            }
        }
    }
}
