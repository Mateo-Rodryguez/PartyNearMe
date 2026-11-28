package com.partynearme.ui.screens

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.partynearme.core.model.FeedbackItem
import com.partynearme.ui.Route
import com.partynearme.ui.Ui
import com.partynearme.ui.attempt
import com.partynearme.ui.timeAgo
import com.partynearme.ui.userMessage
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

private val filters = listOf(null to "All", "received" to "New", "planned" to "Planned", "shipped" to "Shipped")

private fun kindName(kind: String) = when (kind) {
    "love" -> "Loves"
    "problem" -> "Problem"
    else -> "Idea"
}

/**
 * Moderators read what people wrote in Send feedback and tell them what
 * happened to it: planned, shipped (they get one "You asked, we built it"
 * notification), marked helpful, a short reply, or the founding member badge.
 * Moderator-only, so it stays in English like Reports to review.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ModerationFeedbackScreen(ui: Ui) {
    val scope = rememberCoroutineScope()
    var filter by remember { mutableStateOf<String?>(null) }
    var items by remember { mutableStateOf<List<FeedbackItem>?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var replying by remember { mutableStateOf<FeedbackItem?>(null) }
    var founding by remember { mutableStateOf<FeedbackItem?>(null) }

    suspend fun load() {
        attempt { ui.api.moderationFeedback(filter) }.onSuccess { items = it; error = null }.onFailure { error = it.userMessage }
    }
    LaunchedEffect(filter) { items = null; load() }

    fun change(item: FeedbackItem, fields: Map<String, kotlinx.serialization.json.JsonElement>, done: String, update: (FeedbackItem) -> FeedbackItem) {
        scope.launch {
            attempt { ui.api.updateFeedback(item.id, JsonObject(fields)) }
                .onSuccess { items = items?.map { if (it.id == item.id) update(it) else it }; ui.toast(done) }
                .onFailure { ui.toast(it.userMessage) }
        }
    }

    Column {
        BackBar(ui, "Feedback")
        FlowRow(Modifier.padding(horizontal = 12.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            filters.forEach { (id, label) -> ChoiceChip(label, filter == id, { filter = id }) }
        }
        val list = items
        when {
            list == null && error != null -> Message(error.orEmpty()) { scope.launch { load() } }
            list == null -> Box(Modifier.fillMaxSize()) { CircularProgressIndicator(Modifier.align(Alignment.Center)) }
            list.isEmpty() -> Message("Nothing here. Messages from Send feedback show up here.", null)
            else -> LazyColumn(
                Modifier.fillMaxSize(),
                contentPadding = PaddingValues(12.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                items(list, key = { it.id }) { item ->
                    Card(Modifier.fillMaxWidth()) {
                        Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Text(
                                listOfNotNull(
                                    kindName(item.kind), feedbackStatusLabel(item.status), "✦ helpful".takeIf { item.helpful },
                                    timeAgo(item.createdAt), listOfNotNull(item.platform, item.appVersion).joinToString(" "), item.screen,
                                ).joinToString(" · "),
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                            val sender = item.sender
                            if (sender != null) {
                                Row(
                                    Modifier.clickable { ui.nav.open(Route.User(sender.id)) },
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                                ) {
                                    Avatar(sender.avatarUrl, sender.name, 28.dp)
                                    Text(sender.name, fontWeight = FontWeight.SemiBold)
                                    if (sender.foundingMember) FoundingBadge()
                                }
                            } else {
                                Text("Their account was deleted", style = MaterialTheme.typography.bodySmall)
                            }
                            Text(item.body)
                            item.note?.let { Text("Your reply: “$it”", style = MaterialTheme.typography.bodySmall) }
                            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                if (item.status == "received") {
                                    OutlinedButton(onClick = {
                                        change(item, mapOf("status" to JsonPrimitive("planned")), "Marked planned") { it.copy(status = "planned") }
                                    }) { Text("Planned") }
                                }
                                if (item.status != "shipped" && sender != null) {
                                    Button(onClick = {
                                        change(item, mapOf("status" to JsonPrimitive("shipped")),
                                            "Shipped. They get a \"You asked, we built it\" notification.") { it.copy(status = "shipped") }
                                    }) { Text("Shipped") }
                                }
                                OutlinedButton(onClick = {
                                    val on = !item.helpful
                                    change(item, mapOf("helpful" to JsonPrimitive(on)), if (on) "Marked helpful" else "No longer marked helpful") {
                                        it.copy(helpful = on)
                                    }
                                }) { Text(if (item.helpful) "Helpful ✓" else "Helpful") }
                                OutlinedButton(onClick = { replying = item }) { Text(if (item.note != null) "Edit reply" else "Reply") }
                                if (sender != null && !sender.foundingMember) {
                                    OutlinedButton(onClick = { founding = item }) { Text("Give founding badge") }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    replying?.let { item ->
        var note by remember(item) { mutableStateOf(item.note.orEmpty()) }
        AlertDialog(
            onDismissRequest = { replying = null },
            title = { Text("Reply to this message") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("A short note they see under their message, like \"Added in the next update\". Never promise money or prizes.")
                    OutlinedTextField(note, { note = it.take(300) }, minLines = 2)
                }
            },
            confirmButton = {
                TextButton(onClick = {
                    replying = null
                    val text = note.trim().ifEmpty { null }
                    change(item, mapOf("note" to (text?.let { JsonPrimitive(it) } ?: JsonNull)),
                        if (text != null) "Reply saved. They see it under their message." else "Reply removed") { it.copy(note = text) }
                }) { Text("Save") }
            },
            dismissButton = { TextButton(onClick = { replying = null }) { Text("Cancel") } },
        )
    }

    founding?.let { item ->
        AlertDialog(
            onDismissRequest = { founding = null },
            title = { Text("Give ${item.sender?.name ?: "them"} the founding member badge?") },
            text = { Text("It shows on their profile, and they get a thank-you notification.") },
            confirmButton = {
                TextButton(onClick = {
                    founding = null
                    change(item, mapOf("helpful" to JsonPrimitive(true), "give_founding" to JsonPrimitive(true)), "Founding badge given") {
                        it.copy(helpful = true, sender = it.sender?.copy(foundingMember = true))
                    }
                }) { Text("Give badge") }
            },
            dismissButton = { TextButton(onClick = { founding = null }) { Text("Cancel") } },
        )
    }
}
