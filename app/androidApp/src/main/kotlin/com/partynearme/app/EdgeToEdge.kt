package com.partynearme.app

import android.app.Activity
import android.os.Build
import androidx.core.view.WindowCompat

/**
 * Draws the app behind the status and navigation bars on every Android version, the way
 * Android 15 and later always do, with the bars' icons dark on a light theme and light
 * on a dark one. Every screen pads itself with the bars' insets (see App.kt).
 *
 * This replaces androidx's enableEdgeToEdge(), which sets the bar colours with
 * Window.setStatusBarColor and setNavigationBarColor and a short-edges cutout mode:
 * APIs Android 15 deprecated and Google Play reports. Here no deprecated call is made.
 * On Android 14 and older the bars are made see-through by the theme instead
 * (res/values/themes.xml); from Android 15 they always are.
 */
object EdgeToEdge {
    fun apply(activity: Activity, dark: Boolean) {
        val window = activity.window
        WindowCompat.setDecorFitsSystemWindows(window, false)
        if (Build.VERSION.SDK_INT >= 29) {
            // No grey veil over the bars: the app colours what's behind them itself.
            window.isStatusBarContrastEnforced = false
            window.isNavigationBarContrastEnforced = false
        }
        WindowCompat.getInsetsController(window, window.decorView).apply {
            isAppearanceLightStatusBars = !dark
            isAppearanceLightNavigationBars = !dark
        }
    }
}
