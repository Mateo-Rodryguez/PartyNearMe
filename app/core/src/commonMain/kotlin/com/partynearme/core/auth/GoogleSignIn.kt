package com.partynearme.core.auth

import io.ktor.util.generateNonce

/**
 * Sign in with Google straight from Google, not through Supabase's own redirect.
 *
 * Google's account chooser says "to continue to <the address it sends you back to>"
 * until the brand is verified, and Supabase's redirect is our project's random
 * supabase.co address, which looks like a scam. So we ask Google directly for an
 * ID token and send it back to meetbry.com/auth/google (web/functions/auth/google.js),
 * which passes it on to the app. Supabase then swaps the token for a session.
 * This is free; the other fix, a custom Supabase domain, is a paid add-on.
 *
 * The [nonce] stays in the app; Google only sees its SHA-256. Supabase checks the
 * token carries that hash, so a token caught on the way back is useless to anyone
 * without the nonce. [state] ties the answer to this sign-in.
 */
class GoogleSignIn(
    val nonce: String = generateNonce() + generateNonce(),
    val state: String = "app." + generateNonce() + generateNonce(),
) {
    val hashedNonce: String = sha256(nonce.encodeToByteArray()).joinToString("") {
        (it.toInt() and 0xff).toString(16).padStart(2, '0')
    }

    companion object {
        const val AUTHORIZE = "https://accounts.google.com/o/oauth2/v2/auth"
        /** Where Google sends the answer: it must be listed on the Google OAuth client. */
        const val RETURN_PAGE = "https://meetbry.com/auth/google"
    }
}
