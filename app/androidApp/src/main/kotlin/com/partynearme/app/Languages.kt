package com.partynearme.app

import android.app.Activity
import android.app.LocaleManager
import android.content.Context
import android.content.res.Resources
import android.os.Build
import android.os.LocaleList
import com.partynearme.core.i18n.I18n

/**
 * The app's language: the phone's by default, or the one picked in Settings. On
 * Android 13+ the pick is the system's per-app language (also in the phone's own
 * Settings > Apps > Meetbry > Language); before that the app keeps it itself.
 */
object Languages {
    private const val PREFS = "partynearme"
    private const val KEY = "language"

    /** The language picked in Settings ("es"), or null to follow the phone. */
    fun choice(context: Context): String? {
        val code = if (Build.VERSION.SDK_INT >= 33) {
            context.getSystemService(LocaleManager::class.java).applicationLocales.takeUnless { it.isEmpty }?.get(0)?.language
        } else {
            context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, null)
        }
        return code?.takeIf { c -> I18n.languages.any { it.code == c } }
    }

    /** Saves the pick and restarts the screen in it; Android 13+ restarts it by itself. */
    fun set(activity: Activity, code: String?) {
        if (Build.VERSION.SDK_INT >= 33) {
            activity.getSystemService(LocaleManager::class.java).applicationLocales =
                if (code == null) LocaleList.getEmptyLocaleList() else LocaleList.forLanguageTags(code)
        } else {
            activity.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().apply {
                if (code == null) remove(KEY) else putString(KEY, code)
            }.apply()
            activity.recreate()
        }
    }

    /** Loads the language to show. Called before any screen is drawn. */
    fun apply(context: Context) {
        val system = if (Build.VERSION.SDK_INT >= 33) {
            context.getSystemService(LocaleManager::class.java).systemLocales
        } else {
            Resources.getSystem().configuration.locales
        }
        val phone = (0 until system.size()).map { system[it].toLanguageTag() }
        val picked = choice(context)
        val (language, tag) = if (picked == null) {
            I18n.pick(phone)
        } else {
            // Keep the phone's region for dates and numbers when it's the same language ("es-EC").
            picked to (phone.firstOrNull { it.lowercase().split('-', '_').first() == picked } ?: defaultTag(picked))
        }
        val json = if (language == "en") {
            null
        } else {
            runCatching { context.assets.open("i18n/$language.json").bufferedReader().use { it.readText() } }.getOrNull()
        }
        I18n.use(language, tag, json)
    }

    /** Latin American Spanish when there's no phone region to go by. */
    private fun defaultTag(language: String) = if (language == "es") "es-419" else language
}
