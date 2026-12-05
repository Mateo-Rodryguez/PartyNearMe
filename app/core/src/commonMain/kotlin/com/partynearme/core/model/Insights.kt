package com.partynearme.core.model

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

/** How a party did, for its host (docs/host-insights.md). Counts only. */
@Serializable
data class Insights(
    /** "free" or "pro". Everyone is free for now. */
    val tier: String = "free",
    @SerialName("pro_included") val proIncluded: Boolean = false,
    /** The party has started, so show-up numbers mean something. */
    val started: Boolean = false,
    val summary: InsightsSummary,
    /** The deeper sections; null when the host's tier doesn't include them. */
    val pro: ProInsights? = null,
)

@Serializable
data class InsightsSummary(
    @SerialName("seen_by") val seenBy: Int = 0,
    @SerialName("opened_by") val openedBy: Int = 0,
    val saves: Int = 0,
    val shares: Int = 0,
    @SerialName("link_opens") val linkOpens: Int = 0,
    @SerialName("invites_sent") val invitesSent: Int = 0,
    val going: Int = 0,
    val interested: Int = 0,
    val requested: Int = 0,
    @SerialName("checked_in") val checkedIn: Int = 0,
    /** 0 to 1; null before the party starts or with nobody going. */
    @SerialName("show_up_rate") val showUpRate: Double? = null,
)

@Serializable
data class ProInsights(
    @SerialName("rsvp_timing") val rsvpTiming: List<RsvpTiming> = emptyList(),
    /** Check-ins per half hour. */
    val arrivals: List<Arrivals> = emptyList(),
    @SerialName("peak_arrival") val peakArrival: String? = null,
    val sources: List<GuestSource> = emptyList(),
    @SerialName("repeat_guests") val repeatGuests: Int = 0,
    val previous: PreviousParties = PreviousParties(),
)

@Serializable
data class RsvpTiming(val bucket: String, val going: Int)

@Serializable
data class Arrivals(val at: String, val count: Int)

@Serializable
data class GuestSource(val source: String, val guests: Int)

@Serializable
data class PreviousParties(
    val events: List<PreviousParty> = emptyList(),
    @SerialName("avg_going") val avgGoing: Double? = null,
    @SerialName("avg_checked_in") val avgCheckedIn: Double? = null,
    @SerialName("avg_opened_by") val avgOpenedBy: Double? = null,
)

@Serializable
data class PreviousParty(
    val id: String,
    val title: String,
    @SerialName("starts_at") val startsAt: String,
    val going: Int = 0,
    @SerialName("checked_in") val checkedIn: Int = 0,
    @SerialName("opened_by") val openedBy: Int = 0,
)

@Serializable
data class CheckInAt(
    val lat: Double,
    val lng: Double,
    /** How far off the phone says the fix may be, in metres, so a rough fix gets room. */
    val accuracy: Double? = null,
)
