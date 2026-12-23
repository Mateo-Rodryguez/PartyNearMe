package com.partynearme.ui

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import com.partynearme.core.model.LatLng

/** A photo ready to upload: already shrunk and re-encoded by the platform. */
class PickedPhoto(val bytes: ByteArray, val contentType: String)

enum class WebPageState { Loading, Loaded, Failed }

fun interface LocationProvider {
    /** Asks for permission if needed; null when the user says no or there is no fix. */
    suspend fun current(): LatLng?
}

/**
 * A party drawn as a picture for the host to share: a story picture (1080×1920
 * PNG, for Instagram and friends) or a printable A4 poster (PDF) with a big QR
 * code. The texts come translated, so the platform only draws them.
 */
class PartyCard(
    val kind: Kind,
    val title: String,
    val time: String,
    val host: String,
    val coverUrl: String?,
    /** The invite link, which the poster's QR code opens. */
    val link: String,
    /** Above the title on the poster: "You're invited" or "Private party". */
    val overline: String,
    /** "Tap the link to RSVP" on the story; "Scan to RSVP" on the poster. */
    val callToAction: String,
    /** Under the poster's call to action: "Point your phone camera at the code. No app needed." */
    val hint: String,
) {
    enum class Kind { Story, Poster }
}

/** What each phone OS supplies to the shared screens. */
interface Platform {
    /** Returns a function that opens the photo picker. */
    @Composable
    fun rememberPhotoPicker(maxPhotos: Int, onPicked: (List<PickedPhoto>) -> Unit): () -> Unit

    /** Returns a function that opens the camera for one photo, or null when the phone has no camera. */
    @Composable
    fun rememberCamera(onTaken: (PickedPhoto) -> Unit): (() -> Unit)?

    @Composable
    fun rememberLocationProvider(): LocationProvider

    /**
     * Returns a function that asks for permission to show notifications if needed and
     * gives this phone's push token, or null when push isn't available or allowed.
     */
    @Composable
    fun rememberPushTokenProvider(): suspend () -> String?

    /**
     * Shows a sign-in page in an in-app browser and waits for it to send the browser to
     * a [callbackScheme]:// address, which it returns. Null if the user closed the page.
     */
    suspend fun openSignIn(url: String, callbackScheme: String): String?

    /** Opens the phone's share sheet with [text] and a link. */
    fun share(text: String, url: String) {}

    /**
     * Opens a party's spot for directions in the navigation app the person picks
     * (Google Maps, Waze, Apple Maps...). [label] is the venue's name, if any.
     */
    fun openDirections(lat: Double, lng: Double, label: String?) {}

    /** Puts [text] on the clipboard, such as the invite link for a story's Link sticker. */
    fun copyText(text: String) {}

    /** Draws [card] and opens the share sheet with it. False where the platform can't. */
    suspend fun shareCard(card: PartyCard): Boolean = false

    /** The modules of a QR code for [text] (rows of dark or light), or null where the platform can't make one. */
    fun qrCode(text: String): List<BooleanArray>? = null

    /** The language picked in Settings ("es"), or null to follow the phone's. */
    val languageChoice: String? get() = null

    /** Switches the app's language (null: the phone's); the screens start again in it. */
    fun setLanguage(code: String?) {}

    /**
     * Shows a web page inside the app (the privacy policy and terms). [onState] reports
     * loading, loaded or failed. Platforms without a web view show nothing and report failed.
     */
    @Composable
    fun WebPage(url: String, modifier: Modifier, onState: (WebPageState) -> Unit) {
        androidx.compose.runtime.LaunchedEffect(url) { onState(WebPageState.Failed) }
    }

    /** The platform name the server expects with a push token: "android" or "ios". */
    val pushPlatform: String
}
