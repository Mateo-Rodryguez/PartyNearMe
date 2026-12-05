package com.partynearme.core.model

/**
 * A point on the map. [accuracyM] is how far off the phone says its own fix may
 * be, in metres; null for points that aren't a fix (picked on the map, a party).
 */
data class LatLng(val lat: Double, val lng: Double, val accuracyM: Double? = null) {
    /** True for a fix too rough to pin a party on (approximate location is about 2 km out). */
    val isRough: Boolean get() = (accuracyM ?: 0.0) > ROUGH_FIX_M

    companion object {
        const val ROUGH_FIX_M = 200.0
    }
}
