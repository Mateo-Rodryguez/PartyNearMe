package com.partynearme.ui.screens

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.unit.dp
import com.partynearme.core.i18n.t
import com.partynearme.core.model.Event
import com.partynearme.ui.PartyCard
import com.partynearme.ui.Ui
import com.partynearme.ui.attempt
import com.partynearme.ui.eventTime
import com.partynearme.ui.shareParty
import com.partynearme.ui.userMessage
import kotlinx.coroutines.launch

/**
 * The host's invite link: share it, show its QR code (for a flyer or a phone
 * held up at the door), swap it for a new one or turn it off. Whoever opens it
 * without an account sees only the flyer (docs/security.md).
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun InviteLinkCard(ui: Ui, e: Event, onChange: (Event) -> Unit) {
    val scope = rememberCoroutineScope()
    var showQr by remember { mutableStateOf(false) }
    var confirm by remember { mutableStateOf<Boolean?>(null) } // true = new link, false = turn off
    var busy by remember { mutableStateOf(false) }
    val token = e.shareToken
    val canShowQr = remember { ui.platform.qrCode("https://meetbry.com") != null }
    val uriHandler = LocalUriHandler.current
    var making by remember { mutableStateOf(false) }

    // The story picture or the poster, drawn on the phone and handed to the share sheet.
    fun shareCard(kind: PartyCard.Kind) {
        val token = e.shareToken ?: return
        making = true
        scope.launch {
            val story = kind == PartyCard.Kind.Story
            val card = PartyCard(
                kind = kind,
                title = e.title,
                time = eventTime(e.startsAt),
                host = t("Hosted by {name}", "name" to e.organiser.name),
                coverUrl = e.coverUrl,
                link = ui.app.config.inviteLink(token),
                overline = if (e.isPrivate) t("Private party") else t("You're invited"),
                callToAction = when {
                    story && e.isPrivate -> t("Tap the link to ask to join")
                    story -> t("Tap the link to RSVP")
                    e.isPrivate -> t("Scan to ask to join")
                    else -> t("Scan to RSVP")
                },
                hint = t("Point your phone camera at the code. No app needed."),
            )
            if (story) ui.platform.copyText(card.link)
            val shared = runCatching { ui.platform.shareCard(card) }.getOrDefault(false)
            if (shared) {
                ui.track("host_material_made", "kind" to if (story) "story" else "poster", "action" to "shared")
                if (story) ui.toast(t("Link copied. Add a Link sticker to your story and paste it."))
            } else {
                ui.toast(t("Couldn't make the picture"))
            }
            making = false
        }
    }

    fun change(fresh: Boolean) {
        busy = true
        scope.launch {
            attempt { if (fresh) ui.api.renewShareLink(e.id) else ui.api.turnOffShareLink(e.id) }
                .onSuccess {
                    onChange(e.copy(shareToken = it))
                    ui.toast(if (fresh) t("New link made. The old one no longer works.") else t("Link turned off"))
                }
                .onFailure { ui.toast(it.userMessage) }
            busy = false
        }
    }

    Column(
        Modifier.fillMaxWidth().padding(vertical = 8.dp).clip(RoundedCornerShape(20.dp))
            .background(MaterialTheme.colorScheme.surfaceContainer).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Text(t("Invite link"), style = MaterialTheme.typography.titleSmall)
        Text(
            if (token != null) {
                if (e.isPrivate) {
                    t("Anyone with this link sees the flyer: title, time, the rough area and how many are going. Never who's going or the address.")
                } else {
                    t("Anyone with this link sees the flyer: title, time, where it is with directions, and how many are going. Never who's going.")
                }
            } else {
                t("The link is off. Nobody can open the party from an old link or QR code.")
            },
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        if (token != null) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                SecondaryButton(t("Share link"), { shareParty(ui, scope, e) }, icon = Icons.Filled.Share)
                if (canShowQr) SecondaryButton(t("QR code"), { showQr = true })
            }
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                SecondaryButton(t("Poster to print"), { shareCard(PartyCard.Kind.Poster) }, enabled = !making, icon = PartyIcons.Print)
                SecondaryButton(t("Story picture"), { shareCard(PartyCard.Kind.Story) }, enabled = !making)
            }
            TextButton(onClick = { uriHandler.openUri("https://meetbry.com/hosts") }) { Text(t("Tips for getting guests")) }
            Row {
                TextButton(onClick = { confirm = true }, enabled = !busy) { Text(t("Make a new link")) }
                TextButton(onClick = { confirm = false }, enabled = !busy) {
                    Text(t("Turn off"), color = MaterialTheme.colorScheme.error)
                }
            }
        } else {
            TextButton(onClick = { change(true) }, enabled = !busy) { Text(t("Turn the link on")) }
        }
    }

    if (showQr && token != null) {
        val link = ui.app.config.inviteLink(token)
        AlertDialog(
            onDismissRequest = { showQr = false },
            title = { Text(e.title) },
            text = {
                Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    ui.platform.qrCode(link)?.let { QrImage(it) }
                    Text(
                        t("Scanning this opens the party's flyer. Turn the link off any time and this code stops working too."),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            },
            confirmButton = { TextButton(onClick = { showQr = false }) { Text(t("Done")) } },
        )
    }

    confirm?.let { fresh ->
        AlertDialog(
            onDismissRequest = { confirm = null },
            title = { Text(if (fresh) t("Make a new link?") else t("Turn the link off?")) },
            text = {
                Text(
                    if (fresh) {
                        t("The current link and QR code stop working at once. Anyone you want to invite needs the new one.")
                    } else {
                        t("The link and QR code stop working at once. Guests who already RSVP'd keep their place.")
                    },
                )
            },
            confirmButton = {
                TextButton(onClick = { confirm = null; change(fresh) }) {
                    Text(if (fresh) t("Make a new link") else t("Turn off"), color = if (fresh) Color.Unspecified else MaterialTheme.colorScheme.error)
                }
            },
            dismissButton = { TextButton(onClick = { confirm = null }) { Text(t("Not now")) } },
        )
    }
}

/** Black modules on white with a quiet zone, whatever the theme, so every scanner reads it. */
@Composable
private fun QrImage(modules: List<BooleanArray>) {
    Box(Modifier.size(232.dp).clip(RoundedCornerShape(12.dp)).background(Color.White).padding(16.dp)) {
        Canvas(Modifier.size(200.dp)) {
            val n = modules.size
            val cell = size.width / n
            modules.forEachIndexed { y, row ->
                row.forEachIndexed { x, dark ->
                    if (dark) drawRect(Color.Black, Offset(x * cell, y * cell), Size(cell + 0.5f, cell + 0.5f))
                }
            }
        }
    }
}
