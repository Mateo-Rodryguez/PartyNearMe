package com.partynearme.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.partynearme.core.i18n.t
import com.partynearme.core.i18n.tc
import com.partynearme.core.model.Event
import com.partynearme.core.model.Insights
import com.partynearme.core.model.InsightsText
import com.partynearme.ui.Route
import com.partynearme.ui.Ui
import com.partynearme.ui.attempt
import com.partynearme.ui.clockTime
import com.partynearme.ui.dayLabel
import com.partynearme.ui.eventTime
import com.partynearme.ui.parseInstant
import com.partynearme.ui.userMessage
import kotlin.time.Duration.Companion.minutes

/** How a party did, for its host (docs/host-insights.md). Counts only, never who did what. */
@Composable
fun InsightsScreen(ui: Ui, eventId: String) {
    var data by remember { mutableStateOf<Insights?>(null) }
    var party by remember { mutableStateOf<Event?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(eventId) {
        attempt { ui.api.insights(eventId) to ui.api.event(eventId) }
            .onSuccess { (insights, event) -> data = insights; party = event }
            .onFailure { error = it.userMessage }
    }

    Column(Modifier.fillMaxSize()) {
        BackBar(ui, t("Insights"))
        val d = data
        val p = party
        when {
            d == null && error != null -> Message(error!!, null)
            d == null || p == null -> Box(Modifier.fillMaxSize()) { CircularProgressIndicator(Modifier.align(Alignment.Center)) }
            else -> InsightsBody(ui, d, p)
        }
    }
}

@Composable
private fun InsightsBody(ui: Ui, data: Insights, party: Event) {
    val s = data.summary
    val pro = data.pro
    val avg = pro?.previous
    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 8.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Column {
            Text(eventTime(party.startsAt).uppercase(), style = MaterialTheme.typography.labelMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant)
            Text(party.title, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
        }

        val notYet = t("Once the party starts")
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Tile(tc("count", "Going"), "${s.going}", avg?.let { InsightsText.versusAverage(s.going, it.avgGoing) }, Modifier.weight(1f))
            Tile(
                t("Checked in"), "${s.checkedIn}",
                if (data.started) avg?.let { InsightsText.versusAverage(s.checkedIn, it.avgCheckedIn) } else notYet,
                Modifier.weight(1f),
            )
        }
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Tile(
                t("Showed up"),
                s.showUpRate?.let { InsightsText.percent(it) } ?: "–",
                when {
                    s.showUpRate != null -> t("of people going")
                    data.started -> t("Nobody going yet")
                    else -> notYet
                },
                Modifier.weight(1f),
            )
            Tile(t("Opened by"), "${s.openedBy}", avg?.let { InsightsText.versusAverage(s.openedBy, it.avgOpenedBy) }, Modifier.weight(1f))
        }

        Card(t("Reach")) {
            Fact("Saw it in a list", s.seenBy)
            Fact(tc("count", "Interested"), s.interested)
            if (party.isPrivate) Fact("Waiting for approval", s.requested)
            Fact("Saved it", s.saves)
            Fact("Shared from the app", s.shares)
            Fact("Share link opens", s.linkOpens)
            Fact("Chat invites sent", s.invitesSent)
        }

        if (!data.started && s.checkedIn == 0) {
            Text(
                t("Tick guests off on the guest list as they arrive, or they can tap “I'm here” at the party. That's how show-ups and arrival times are counted."),
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.clip(RoundedCornerShape(12.dp)).clickable { ui.nav.open(Route.Guests(party.id, party.title)) }
                    .padding(4.dp),
            )
        }

        if (pro != null) {
            Card(t("How guests found it")) {
                if (pro.sources.isEmpty()) {
                    Muted(t("Once people say they're going, you'll see where they came across your party."))
                } else {
                    Bars(pro.sources.map { InsightsText.source(it.source) to it.guests })
                }
                if (s.going > 0) {
                    Text(
                        if (pro.repeatGuests > 0) t("{repeat} of {going} going came to one of your earlier parties.", "repeat" to pro.repeatGuests, "going" to s.going)
                        else t("Everyone going is new to your parties."),
                        style = MaterialTheme.typography.bodyMedium,
                    )
                }
            }
            Card(t("When people said yes")) {
                if (s.going == 0) Muted(t("No one's going yet."))
                else Bars(pro.rsvpTiming.map { InsightsText.timing(it.bucket) to it.going })
            }
            Card(t("Arrivals")) {
                if (pro.arrivals.isEmpty()) {
                    Muted(t("No check-ins yet."))
                } else {
                    pro.peakArrival?.let { peak ->
                        val end = parseInstant(peak)?.plus(30.minutes)?.toString()
                        Text(t("Busiest from {from} to {to}", "from" to clockTime(peak), "to" to (end?.let { clockTime(it) } ?: "")),
                            style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold)
                    }
                    Bars(pro.arrivals.map { clockTime(it.at) to it.count })
                }
            }
            if (pro.previous.events.isNotEmpty()) {
                Card(t("Your last parties")) {
                    CompareRow(t("Party"), tc("count", "Going"), tc("count", "Here"), t("Opened"), header = true)
                    CompareRow(t("This one"), "${s.going}", "${s.checkedIn}", "${s.openedBy}", bold = true)
                    pro.previous.events.forEach { prev ->
                        CompareRow(
                            "${prev.title} · ${dayLabel(prev.startsAt)}", "${prev.going}", "${prev.checkedIn}", "${prev.openedBy}",
                            onClick = { ui.nav.open(Route.Insights(prev.id)) },
                        )
                    }
                }
            }
        }
        Muted(t("Counts only: insights never show who did what."))
        Spacer(Modifier.height(24.dp))
    }
}

@Composable
private fun Tile(label: String, value: String, note: String?, modifier: Modifier = Modifier) {
    Column(
        modifier.clip(RoundedCornerShape(20.dp)).background(MaterialTheme.colorScheme.surfaceContainer).padding(14.dp),
    ) {
        Text(value, style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.ExtraBold)
        Text(label, style = MaterialTheme.typography.titleSmall)
        note?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant) }
    }
}

@Composable
private fun Card(title: String, content: @Composable () -> Unit) {
    Column(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(20.dp)).background(MaterialTheme.colorScheme.surfaceContainer)
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Text(title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
        content()
    }
}

@Composable
private fun Fact(label: String, value: Int) {
    Row(Modifier.fillMaxWidth()) {
        Text(label, Modifier.weight(1f), color = MaterialTheme.colorScheme.onSurfaceVariant)
        Text("$value", fontWeight = FontWeight.Bold)
    }
}

@Composable
private fun Muted(text: String) {
    Text(text, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
}

/** One series of horizontal bars with the value at the end; the longest bar is the biggest value. */
@Composable
private fun Bars(rows: List<Pair<String, Int>>) {
    val max = maxOf(1, rows.maxOfOrNull { it.second } ?: 1)
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        rows.forEach { (label, value) ->
            Row(
                Modifier.fillMaxWidth().semantics(mergeDescendants = true) { contentDescription = "$label: $value" },
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Text(label, Modifier.weight(0.45f), style = MaterialTheme.typography.bodyMedium, maxLines = 1,
                    overflow = TextOverflow.Ellipsis)
                Box(Modifier.weight(0.45f).height(10.dp)) {
                    if (value > 0) {
                        Box(
                            Modifier.fillMaxWidth(value.toFloat() / max).fillMaxHeight()
                                .clip(RoundedCornerShape(topEnd = 4.dp, bottomEnd = 4.dp))
                                .background(MaterialTheme.colorScheme.primary),
                        )
                    }
                }
                Text("$value", Modifier.width(32.dp), style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.Bold,
                    textAlign = TextAlign.End)
            }
        }
    }
}

@Composable
private fun CompareRow(
    name: String, going: String, here: String, opened: String,
    header: Boolean = false, bold: Boolean = false, onClick: (() -> Unit)? = null,
) {
    val weight = if (header || bold) FontWeight.Bold else FontWeight.Normal
    val color = if (header) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface
    val style = MaterialTheme.typography.bodyMedium
    Row(
        Modifier.fillMaxWidth().let { if (onClick != null) it.clickable(onClick = onClick) else it }.padding(vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(name, Modifier.weight(1f), style = style, fontWeight = weight, color = if (onClick != null) MaterialTheme.colorScheme.primary else color,
            maxLines = 1, overflow = TextOverflow.Ellipsis)
        listOf(going, here, opened).forEach {
            Text(it, Modifier.width(56.dp), style = style, fontWeight = weight, color = color, textAlign = TextAlign.End)
        }
    }
}
