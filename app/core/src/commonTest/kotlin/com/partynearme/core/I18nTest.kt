package com.partynearme.core

import com.partynearme.core.i18n.I18n
import com.partynearme.core.i18n.t
import com.partynearme.core.i18n.tc
import com.partynearme.core.i18n.tn
import kotlin.test.AfterTest
import kotlin.test.Test
import kotlin.test.assertEquals

class I18nTest {
    private val spanish = """{"Saved":"Guardado","tab|Post":"Publicar","Hi {name}":"Hola {name}",
        "{n} people going":{"one":"Va {n} persona","other":"Van {n} personas"}}"""

    @AfterTest
    fun english() = I18n.use("en")

    @Test
    fun englishIsAsWritten() {
        I18n.use("en")
        assertEquals("Saved", t("Saved"))
        assertEquals("Hi Ana", t("Hi {name}", "name" to "Ana"))
        assertEquals("1 person going", tn("{n} person going", "{n} people going", 1))
        assertEquals("1,200 people going", tn("{n} person going", "{n} people going", 1200))
    }

    @Test
    fun spanish() {
        I18n.use("es", "es-EC", spanish)
        assertEquals("Guardado", t("Saved"))
        assertEquals("Publicar", tc("tab", "Post"))
        assertEquals("Post", t("Post"))
        assertEquals("Hola Ana", t("Hi {name}", "name" to "Ana"))
        assertEquals("Va 1 persona", tn("{n} person going", "{n} people going", 1))
        assertEquals("Van 3 personas", tn("{n} person going", "{n} people going", 3))
        assertEquals("Van 12.500 personas", tn("{n} person going", "{n} people going", 12500))
        assertEquals("2,3", I18n.decimal(2.3))
        assertEquals("5", I18n.decimal(5.0))
        assertEquals("Not translated", t("Not translated"))
    }

    @Test
    fun picksThePhonesFirstLanguageItHas() {
        assertEquals("es" to "es-EC", I18n.pick(listOf("fr-FR", "es-EC", "en-GB")))
        assertEquals("en" to "en-GB", I18n.pick(listOf("en-GB")))
        assertEquals("en" to "en", I18n.pick(listOf("de-DE")))
    }
}
