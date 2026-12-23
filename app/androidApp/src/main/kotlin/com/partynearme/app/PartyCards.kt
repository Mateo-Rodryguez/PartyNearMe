package com.partynearme.app

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import android.graphics.pdf.PdfDocument
import android.os.Build
import com.partynearme.ui.PartyCard
import java.io.File
import java.io.FileOutputStream
import java.net.URL

/**
 * Draws a host's party pictures with Android's own canvas (nothing to pay for,
 * nothing leaves the phone until the host shares it): the story picture as a
 * 1080×1920 PNG and the poster as a one-page A4 PDF with a big QR code. The
 * web draws the same two in web/src/lib/storyCard.ts and pages/Poster.tsx.
 */
internal object PartyCards {
    private const val PINK = 0xFFFF3D7F.toInt()
    private const val VIOLET = 0xFF8B5CF6.toInt()
    private val COVERS = listOf(
        0xFFFF3D7F.toInt() to 0xFF6D28D9.toInt(),
        0xFFFF8A3D.toInt() to 0xFFDB2777.toInt(),
        0xFF06B6D4.toInt() to 0xFF7C3AED.toInt(),
        0xFF8B5CF6.toInt() to 0xFF1E1B4B.toInt(),
        0xFF22C55E.toInt() to 0xFF0E7490.toInt(),
    )

    /** The cover photo, or null (the card then draws the party's gradient). Call off the main thread. */
    fun loadCover(url: String?): Bitmap? = url?.let {
        runCatching {
            URL(it).openConnection().apply { connectTimeout = 8_000; readTimeout = 8_000 }.getInputStream()
                .use { stream -> BitmapFactory.decodeStream(stream) }
        }.getOrNull()
    }

    fun story(card: PartyCard, cover: Bitmap?, dir: File): File {
        val w = 1080f
        val h = 1920f
        val bitmap = Bitmap.createBitmap(w.toInt(), h.toInt(), Bitmap.Config.ARGB_8888)
        val c = Canvas(bitmap)
        c.drawRect(0f, 0f, w, h, Paint().apply { shader = LinearGradient(0f, 0f, w, h, PINK, VIOLET, Shader.TileMode.CLAMP) })
        c.drawRect(0f, 0f, w, h, Paint().apply { color = Color.argb(89, 11, 10, 16) })

        val box = RectF(80f, 240f, w - 80f, 240f + (w - 160f))
        drawCover(c, card.title, cover, box, 56f)

        val white = text(84f, heavy = true, color = Color.WHITE)
        var top = box.bottom + 64f
        for (line in wrap(card.title, white, w - 160f, 3)) {
            c.drawText(line, 80f, top - white.ascent(), white)
            top += 100f
        }
        top += 16f
        val time = text(46f, heavy = false, color = Color.WHITE, bold = true)
        c.drawText(fit(card.time, time, w - 160f), 80f, top - time.ascent(), time)
        top += 66f
        val host = text(40f, heavy = false, color = Color.argb(209, 255, 255, 255))
        c.drawText(fit(card.host, host, w - 160f), 80f, top - host.ascent(), host)

        // Room for the story's Link sticker, and the brand under it.
        val pill = RectF(80f, h - 300f, w - 80f, h - 188f)
        c.drawRoundRect(pill, 56f, 56f, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.WHITE })
        val cta = text(42f, heavy = false, color = PINK, bold = true).apply { textAlign = Paint.Align.CENTER }
        c.drawText(fit("${card.callToAction} ↓", cta, pill.width() - 64f), w / 2, pill.centerY() - (cta.ascent() + cta.descent()) / 2, cta)
        val brand = text(44f, heavy = true, color = Color.argb(230, 255, 255, 255)).apply { textAlign = Paint.Align.CENTER }
        c.drawText("Meetbry", w / 2, h - 120f, brand)

        val file = File(dir, "meetbry-story.png")
        FileOutputStream(file).use { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) }
        bitmap.recycle()
        return file
    }

    /** A4 in PDF points (1/72 inch). */
    fun poster(card: PartyCard, cover: Bitmap?, qr: List<BooleanArray>, dir: File): File {
        val w = 595f
        val h = 842f
        val m = 34f // About 12 mm.
        val pdf = PdfDocument()
        val page = pdf.startPage(PdfDocument.PageInfo.Builder(w.toInt(), h.toInt(), 1).create())
        val c = page.canvas
        c.drawColor(Color.WHITE)

        // Everything under the cover is measured first, so the cover takes what's left.
        val title = text(34f, heavy = true, color = 0xFF111111.toInt())
        val titleLines = wrap(card.title, title, w - 2 * m, 3)
        val qrSize = 176f
        val below = 18f + 14f + titleLines.size * 40f + 8f + 22f + 6f + 18f + 16f + qrSize + 20f + 24f
        val box = RectF(m, m, w - m, h - m - below)
        drawCover(c, card.title, cover, box, 17f)

        var top = box.bottom + 18f
        val over = text(10f, heavy = false, color = PINK, bold = true).apply { letterSpacing = 0.12f }
        c.drawText(card.overline.uppercase(), m, top - over.ascent(), over)
        top += 14f
        for (line in titleLines) {
            c.drawText(line, m, top - title.ascent(), title)
            top += 40f
        }
        top += 8f
        val time = text(16f, heavy = false, color = 0xFF111111.toInt(), bold = true)
        c.drawText(fit(card.time, time, w - 2 * m), m, top - time.ascent(), time)
        top += 22f + 6f
        val host = text(12f, heavy = false, color = 0xFF555555.toInt())
        c.drawText(fit(card.host, host, w - 2 * m), m, top - host.ascent(), host)
        top += 18f + 16f

        drawQr(c, qr, m, top, qrSize)
        val textX = m + qrSize + 20f
        val textW = w - m - textX
        val cta = text(22f, heavy = true, color = 0xFF111111.toInt())
        var y = top + 30f
        for (line in wrap(card.callToAction, cta, textW, 2)) {
            c.drawText(line, textX, y - cta.ascent(), cta)
            y += 28f
        }
        y += 6f
        val hint = text(11f, heavy = false, color = 0xFF111111.toInt())
        for (line in wrap(card.hint, hint, textW, 3)) {
            c.drawText(line, textX, y - hint.ascent(), hint)
            y += 15f
        }
        y += 6f
        val link = text(9f, heavy = false, color = 0xFF555555.toInt())
        for (line in chunk(card.link.removePrefix("https://"), link, textW)) {
            c.drawText(line, textX, y - link.ascent(), link)
            y += 12f
        }

        val brand = text(14f, heavy = true, color = 0xFF111111.toInt()).apply { textAlign = Paint.Align.CENTER }
        c.drawText("Meetbry", w / 2, h - m, brand)

        pdf.finishPage(page)
        val file = File(dir, "meetbry-poster.pdf")
        FileOutputStream(file).use { pdf.writeTo(it) }
        pdf.close()
        return file
    }

    private fun drawCover(c: Canvas, key: String, cover: Bitmap?, box: RectF, radius: Float) {
        c.save()
        c.clipPath(Path().apply { addRoundRect(box, radius, radius, Path.Direction.CW) })
        if (cover != null) {
            val scale = maxOf(box.width() / cover.width, box.height() / cover.height)
            val dw = cover.width * scale
            val dh = cover.height * scale
            val dst = RectF(box.centerX() - dw / 2, box.centerY() - dh / 2, box.centerX() + dw / 2, box.centerY() + dh / 2)
            c.drawBitmap(cover, null, dst, Paint(Paint.FILTER_BITMAP_FLAG))
        } else {
            // Same pick as the web's coverFor(): Java's String.hashCode is the same 31-hash.
            val (a, b) = COVERS[(key.hashCode() and 0x7fffffff) % COVERS.size]
            c.drawRect(box, Paint().apply { shader = LinearGradient(box.left, box.top, box.right, box.bottom, a, b, Shader.TileMode.CLAMP) })
        }
        c.restore()
    }

    /** Black modules on white with a quiet zone, so every phone camera reads it. */
    private fun drawQr(c: Canvas, modules: List<BooleanArray>, x: Float, y: Float, size: Float) {
        c.drawRect(x, y, x + size, y + size, Paint().apply { color = Color.WHITE })
        val n = modules.size + 8
        val cell = size / n
        val black = Paint().apply { color = Color.BLACK }
        modules.forEachIndexed { row, cells ->
            cells.forEachIndexed { col, dark ->
                if (dark) {
                    val left = x + (col + 4) * cell
                    val top = y + (row + 4) * cell
                    c.drawRect(left, top, left + cell + 0.3f, top + cell + 0.3f, black)
                }
            }
        }
    }

    private fun text(size: Float, heavy: Boolean, color: Int, bold: Boolean = heavy) = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        textSize = size
        this.color = color
        typeface = when {
            heavy && Build.VERSION.SDK_INT >= 28 -> Typeface.create(Typeface.DEFAULT, 800, false)
            bold -> Typeface.DEFAULT_BOLD
            else -> Typeface.DEFAULT
        }
    }

    /** Words on lines that fit [width]; what doesn't fit in [max] lines ends with an ellipsis. */
    private fun wrap(text: String, paint: Paint, width: Float, max: Int): List<String> {
        val lines = mutableListOf<String>()
        var line = ""
        for (word in text.trim().split(Regex("\\s+"))) {
            val next = if (line.isEmpty()) word else "$line $word"
            if (paint.measureText(next) <= width || line.isEmpty()) {
                line = next
            } else {
                lines += line
                line = word
            }
        }
        if (line.isNotEmpty()) lines += line
        if (lines.size <= max) return lines.map { fit(it, paint, width) }
        return lines.take(max - 1).map { fit(it, paint, width) } + fit("${lines[max - 1]} ${lines[max]}…", paint, width)
    }

    private fun fit(text: String, paint: Paint, width: Float): String {
        if (paint.measureText(text) <= width) return text
        var cut = text
        while (cut.length > 1 && paint.measureText("$cut…") > width) cut = cut.dropLast(1)
        return "${cut.trimEnd()}…"
    }

    /** A long link broken anywhere, for it has no spaces. */
    private fun chunk(text: String, paint: Paint, width: Float): List<String> {
        val lines = mutableListOf<String>()
        var rest = text
        while (rest.isNotEmpty()) {
            var n = rest.length
            while (n > 1 && paint.measureText(rest, 0, n) > width) n--
            lines += rest.take(n)
            rest = rest.drop(n)
        }
        return lines
    }
}
