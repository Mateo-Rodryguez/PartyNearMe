package com.partynearme.ui.screens

import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.partynearme.core.i18n.t
import com.partynearme.ui.Brand

/**
 * The quiet "Founding member" pill on a profile, the same as on the website
 * and iPhone: a gradient hairline with a small spark, so it reads as an
 * honour rather than an ad. Moderators give it by hand to people who helped
 * shape Meetbry early on.
 */
@Composable
fun FoundingBadge(modifier: Modifier = Modifier) {
    Row(
        modifier
            .border(1.dp, Brand.gradient, CircleShape)
            .padding(horizontal = 10.dp, vertical = 4.dp)
            .semantics { contentDescription = t("Founding member") + ": " + t("One of the people who helped shape Meetbry early on") },
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        Text("✦", color = MaterialTheme.colorScheme.primary, style = MaterialTheme.typography.labelMedium, modifier = Modifier.size(14.dp))
        Text(t("Founding member"), style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.SemiBold)
    }
}

/** What each feedback status means to the sender. Nothing here promises anything in return. */
fun feedbackStatusLabel(status: String): String = when (status) {
    "planned" -> t("Planned")
    "shipped" -> t("Shipped")
    else -> t("Received")
}

fun feedbackStatusHint(status: String): String = when (status) {
    "planned" -> t("We're going to build this.")
    "shipped" -> t("You asked, we built it. It's in Meetbry now.")
    else -> t("Mateo reads every message.")
}
