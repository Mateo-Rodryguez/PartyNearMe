# R8 rules for the release (and "shrunk" CI) builds. Libraries bring their own
# rules (Kotlin serialization, Ktor, Firebase, Sentry, Coil); these cover the rest.

# Readable line numbers in crash reports once the mapping file is applied.
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile

# MapLibre draws the map in native code that calls back into these classes by name.
-keep class org.maplibre.** { *; }
-dontwarn org.maplibre.**

# Optional classes some libraries look for at run time and do without.
-dontwarn org.slf4j.**
-dontwarn java.lang.management.**
-dontwarn javax.naming.**
