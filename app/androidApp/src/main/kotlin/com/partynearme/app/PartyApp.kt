package com.partynearme.app

import android.app.Application
import android.content.Context
import com.partynearme.core.AppConfig
import com.partynearme.core.PartyNearMe
import com.partynearme.core.auth.SettingsSessionStore
import com.partynearme.core.cache.SettingsFeedCache
import com.partynearme.core.prefs.Preferences
import com.partynearme.ui.Navigator
import com.russhwolf.settings.SharedPreferencesSettings
import io.ktor.client.engine.okhttp.OkHttp
import kotlinx.coroutines.MainScope

/** Public values only: the anon key is meant to ship in apps, and RLS protects the data. */
private val CONFIG = AppConfig(
    apiBaseUrl = "https://partynearme-api.onrender.com",
    supabaseUrl = "https://vvkckzrhzgdrazhjitse.supabase.co",
    supabaseKey = "sb_publishable_lU8CqYjRgUy5kr9Y8QbBNQ_NiPtoCil",
    // PostHog EU project "PartyNearMe" (public, write-only token; docs/deploy.md).
    posthogKey = "phc_B4hyjqciBxdUAianpS5sdiwKvHqwccTDQpu6wLTdGcyw",
    // Google OAuth web client (public ID): Google sign-in names meetbry.com, not supabase.co.
    googleClientId = "930264999975-u3o92d2kdmuvqbi5mp43ks25n38n08d8.apps.googleusercontent.com",
)

class PartyApp : Application() {
    lateinit var core: PartyNearMe
        private set
    val navigator = Navigator()
    val scope = MainScope()

    override fun onCreate() {
        super.onCreate()
        Languages.apply(this)
        val settings = SharedPreferencesSettings(getSharedPreferences("partynearme", Context.MODE_PRIVATE))
        core = PartyNearMe(
            CONFIG, SettingsSessionStore(settings), OkHttp.create(),
            feedCache = SettingsFeedCache(settings), preferences = Preferences(settings), platform = "android",
            appVersion = runCatching { packageManager.getPackageInfo(packageName, 0).versionName }.getOrNull(),
        )
        createPushChannel(this)
    }
}
