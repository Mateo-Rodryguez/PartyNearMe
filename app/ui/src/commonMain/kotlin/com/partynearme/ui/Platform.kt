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
