package com.partynearme.core

/** Where the app talks to. Both values are public; no secrets ship in the app. */
data class AppConfig(
    /** The Meetbry API on Render, without a trailing slash. */
    val apiBaseUrl: String,
    /** The Supabase project URL, for sign-in. */
    val supabaseUrl: String,
    /** Supabase's publishable (anon) key, which is safe to embed. */
    val supabaseKey: String,
    /** PostHog's project key (public, write-only). Null turns analytics off. */
    val posthogKey: String? = null,
    val posthogHost: String = "https://eu.i.posthog.com",
    /**
     * The Google OAuth web client's ID (public), for Google sign-in that names meetbry.com
     * rather than the supabase.co address (auth/GoogleSignIn.kt). Null uses Supabase's page.
     */
    val googleClientId: String? = null,
) {
    /** Links starting with this open the app: browser sign-in coming back, and shared parties and posts. */
    val appScheme: String get() = "partynearme"

    /** Where browser sign-in (Google, later Apple) returns to. Supabase must allow it under Redirect URLs. */
    val authCallback: String get() = "$appScheme://auth-callback"

    /** The web page the password reset email leads to. */
    val resetPasswordPage: String get() = "$apiBaseUrl/reset-password"

    /** Share links: public pages with a preview and an "Open in Meetbry" button. */
    fun partyLink(id: String): String = "$apiBaseUrl/e/$id"

    /**
     * A party's own share link, which its host can turn off or renew
     * (docs/security.md); the id link when there is none.
     */
    fun partyLink(id: String, shareToken: String?): String =
        if (shareToken != null) inviteLink(shareToken) else partyLink(id)
    fun inviteLink(token: String): String = "https://meetbry.com/i/$token"
    fun postLink(id: String): String = "$apiBaseUrl/p/$id"
}
