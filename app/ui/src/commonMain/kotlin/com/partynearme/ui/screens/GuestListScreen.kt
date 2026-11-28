package com.partynearme.ui.screens

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Person
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.partynearme.core.i18n.t
import com.partynearme.core.model.Guest
import com.partynearme.core.model.GuestList
import com.partynearme.core.model.Person
import com.partynearme.ui.Route
import com.partynearme.ui.Ui
import com.partynearme.ui.attempt
import com.partynearme.ui.userMessage
import kotlinx.coroutines.launch

/** A party's guest list: requests to approve or decline, then who's going, ticked off at the door. */
@Composable
fun GuestListScreen(ui: Ui, eventId: String, title: String) {
    val scope = rememberCoroutineScope()
    var list by remember { mutableStateOf<GuestList?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var working by remember { mutableStateOf<String?>(null) }
    var blocking by remember { mutableStateOf<Person?>(null) }
    LaunchedEffect(eventId) {
        attempt { ui.api.guests(eventId) }.onSuccess { list = it }.onFailure { error = it.userMessage }
    }

    fun answer(person: Person, approve: Boolean) {
        working = person.id
        scope.launch {
            attempt { if (approve) ui.api.approveGuest(eventId, person.id) else ui.api.removeGuest(eventId, person.id) }
                .onSuccess {
                    list = list?.let { l ->
                        GuestList(
                            requested = l.requested.filter { it.id != person.id },
                            going = if (approve) l.going + Guest.of(person) else l.going.filter { it.id != person.id },
                        )
                    }
                    if (approve) ui.toast("${person.name} is on the list")
                }
                .onFailure { ui.toast(it.userMessage) }
            working = null
        }
    }

    // Blocking cuts every tie (docs/security.md): the server takes them off your parties and unfollows both ways.
    fun block(person: Person) {
        working = person.id
        scope.launch {
            attempt { ui.api.block(person.id) }
                .onSuccess {
                    list = list?.let { l ->
                        GuestList(requested = l.requested.filter { it.id != person.id }, going = l.going.filter { it.id != person.id })
                    }
                    ui.toast(t("{name} is blocked", "name" to person.name))
                }
                .onFailure { ui.toast(it.userMessage) }
            working = null
        }
    }

    fun setArrived(guest: Guest, arrived: Boolean) {
        fun mark(on: Boolean) {
            list = list?.let { l -> l.copy(going = l.going.map { if (it.id == guest.id) it.copy(checkedIn = on) else it }) }
        }
        mark(arrived)
        scope.launch {
            attempt { ui.api.setGuestCheckIn(eventId, guest.id, arrived) }
                .onFailure { mark(!arrived); ui.toast(it.userMessage) }
        }
    }

    Column(Modifier.fillMaxSize()) {
        BackBar(ui, "Guest list")
        val l = list
        when {
            l == null && error != null -> Message(error!!, null)
            l == null -> Box(Modifier.fillMaxSize()) { CircularProgressIndicator(Modifier.align(Alignment.Center)) }
            l.requested.isEmpty() && l.going.isEmpty() -> EmptyState(
                Icons.Filled.Person,
                "No guests yet",
                body = "People going to $title show up here, to tick off as they arrive.",
            )
            else -> LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(horizontal = 16.dp, vertical = 8.dp)) {
                if (l.requested.isNotEmpty()) {
                    item { SectionHeader("Asking to come (${l.requested.size})", Modifier.padding(vertical = 8.dp)) }
                    items(l.requested, key = { "r" + it.id }) { person ->
                        GuestRow(ui, person) {
                            PrimaryButton("Let in", { answer(person, true) }, compact = true, busy = working == person.id)
                            IconButton(onClick = { answer(person, false) }, enabled = working == null) {
                                Icon(Icons.Filled.Close, "Decline")
                            }
                            BlockButton(person, enabled = working == null) { blocking = person }
                        }
                    }
                }
                if (l.going.isNotEmpty()) {
                    item {
                        val here = l.going.count { it.checkedIn }
                        SectionHeader(t("Going ({n}) · {here} here", "n" to l.going.size, "here" to here), Modifier.padding(top = 16.dp, bottom = 4.dp))
                        Text(
                            t("Tick people off as they arrive, for your insights."),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.padding(bottom = 8.dp),
                        )
                    }
                    items(l.going, key = { "g" + it.id }) { guest ->
                        val person = guest.person
                        GuestRow(ui, person) {
                            if (guest.checkedIn) {
                                PrimaryButton(t("Here"), { setArrived(guest, false) }, compact = true, icon = Icons.Filled.Check)
                            } else {
                                SecondaryButton(t("Arrived?"), { setArrived(guest, true) })
                            }
                            if (person.id != ui.myId) {
                                IconButton(onClick = { answer(person, false) }, enabled = working == null) {
                                    Icon(Icons.Filled.Close, "Take off the list")
                                }
                                BlockButton(person, enabled = working == null) { blocking = person }
                            }
                        }
                    }
                }
            }
        }
    }
    blocking?.let { person ->
        AlertDialog(
            onDismissRequest = { blocking = null },
            title = { Text(t("Block {name}?", "name" to person.name)) },
            text = { Text(t("They come off this list and can't see your parties, RSVP to them, follow you or message you. They aren't told.")) },
            confirmButton = {
                TextButton(onClick = { blocking = null; block(person) }) {
                    Text(t("Block"), color = MaterialTheme.colorScheme.error)
                }
            },
            dismissButton = { TextButton(onClick = { blocking = null }) { Text(t("Not now")) } },
        )
    }
}

@Composable
private fun BlockButton(person: Person, enabled: Boolean, onClick: () -> Unit) {
    IconButton(onClick = onClick, enabled = enabled) {
        Icon(PartyIcons.Block, t("Block {name}", "name" to person.name), tint = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

@Composable
private fun GuestRow(ui: Ui, person: Person, actions: @Composable () -> Unit) {
    Row(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).clickable { ui.nav.open(Route.User(person.id)) }
            .padding(vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Avatar(person.avatarUrl, person.name, 48.dp)
        Column(Modifier.weight(1f)) {
            Text(person.name, style = MaterialTheme.typography.titleSmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
            person.username?.let {
                Text("@$it", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
        actions()
    }
}
