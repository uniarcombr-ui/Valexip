package br.com.meuvalepix.app

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Typeface
import com.google.zxing.BarcodeFormat
import com.google.zxing.EncodeHintType
import com.google.zxing.qrcode.QRCodeWriter
import org.json.JSONObject

/** Thermal layout for APE event participation titles. */
object EventTitleBitmapGenerator {
    private const val WIDTH = 384
    private const val QR_SIZE = 184
    private const val MARGIN = 12f
    private const val HEADER_MAX_HEIGHT = 110f

    private fun paint(size: Float, bold: Boolean = false) = Paint().apply {
        color = Color.BLACK
        textSize = size
        typeface = Typeface.create("sans-serif", if (bold) Typeface.BOLD else Typeface.NORMAL)
        isAntiAlias = false
        isFilterBitmap = false
        textAlign = Paint.Align.CENTER
    }

    private fun wrap(value: String, p: Paint, maxWidth: Float): List<String> {
        val result = mutableListOf<String>()
        var current = ""
        value.trim().split(Regex("\\s+")).filter { it.isNotBlank() }.forEach { word ->
            val candidate = if (current.isEmpty()) word else "$current $word"
            if (current.isNotEmpty() && p.measureText(candidate) > maxWidth) {
                result += current
                current = word
            } else current = candidate
        }
        if (current.isNotEmpty()) result += current
        return result
    }

    fun fromJson(json: String, context: Context): Bitmap {
        require(json.isNotBlank() && json.length <= 10_000) { "Dados do título inválidos." }
        val data = JSONObject(json)
        val code = data.optString("code")
        val url = data.optString("url")
        require(code.matches(Regex("[A-Za-z0-9_-]{24}"))) { "Código do título inválido." }
        require(url.startsWith("https://") && url.length <= 2_000) { "Endereço de consulta inválido." }

        val logoSource = BitmapFactory.decodeResource(context.resources, R.drawable.ape_header)
            ?: throw IllegalStateException("Não foi possível carregar a logomarca APE.")
        val logoScale = minOf(
            (WIDTH - MARGIN * 2) / logoSource.width.toFloat(),
            HEADER_MAX_HEIGHT / logoSource.height.toFloat()
        )
        val logoWidth = (logoSource.width * logoScale).toInt().coerceAtLeast(1)
        val logoHeight = (logoSource.height * logoScale).toInt().coerceAtLeast(1)
        val logo = Bitmap.createScaledBitmap(logoSource, logoWidth, logoHeight, true)
        if (logo !== logoSource) logoSource.recycle()

        val qrMatrix = QRCodeWriter().encode(
            url, BarcodeFormat.QR_CODE, QR_SIZE, QR_SIZE,
            mapOf(EncodeHintType.MARGIN to 1)
        )
        val qr = Bitmap.createBitmap(QR_SIZE, QR_SIZE, Bitmap.Config.ARGB_8888)
        val row = IntArray(QR_SIZE)
        for (y in 0 until QR_SIZE) {
            for (x in 0 until QR_SIZE) row[x] = if (qrMatrix[x, y]) Color.BLACK else Color.WHITE
            qr.setPixels(row, 0, QR_SIZE, 0, y, QR_SIZE, 1)
        }

        val fields = listOf(
            Triple("TÍTULO DE CAPITALIZAÇÃO PREMIÁVEL", 17f, true),
            Triple("${data.optString("eventName")} — ${data.optString("prizeName")}", 16f, true),
            Triple("Nº DO GRUPO: ${data.optInt("groupNumber").toString().padStart(3, '0')}", 22f, true),
            Triple("Código de consulta: $code", 14f, false),
            Triple("Guarde esta via como comprovante.", 15f, true)
        )
        var height = logoHeight + QR_SIZE + 62f
        fields.forEach { (value, size, bold) ->
            height += wrap(value, paint(size, bold), WIDTH - MARGIN * 2).size * (size + 5f) + 7f
        }

        val bitmap = Bitmap.createBitmap(WIDTH, height.toInt().coerceAtLeast(500), Bitmap.Config.ARGB_8888)
        bitmap.eraseColor(Color.WHITE)
        val canvas = Canvas(bitmap)
        var y = 10f
        canvas.drawBitmap(logo, (WIDTH - logoWidth) / 2f, y, Paint().apply {
            isAntiAlias = true
            isFilterBitmap = true
        })
        y += logoHeight + 8f
        logo.recycle()

        fields.take(3).forEach { (value, size, bold) ->
            val p = paint(size, bold)
            wrap(value, p, WIDTH - MARGIN * 2).forEach { line ->
                y += size
                canvas.drawText(line, WIDTH / 2f, y, p)
                y += 4f
            }
            y += 5f
        }
        canvas.drawBitmap(qr, (WIDTH - QR_SIZE) / 2f, y, Paint().apply {
            isAntiAlias = false
            isFilterBitmap = false
        })
        y += QR_SIZE + 8f
        qr.recycle()

        fields.drop(3).forEach { (value, size, bold) ->
            val p = paint(size, bold)
            wrap(value, p, WIDTH - MARGIN * 2).forEach { line ->
                y += size
                canvas.drawText(line, WIDTH / 2f, y, p)
                y += 4f
            }
            y += 5f
        }

        val cropped = Bitmap.createBitmap(bitmap, 0, 0, WIDTH, (y + 24f).toInt().coerceAtMost(bitmap.height))
        bitmap.recycle()
        val pixels = IntArray(WIDTH)
        for (line in 0 until cropped.height) {
            cropped.getPixels(pixels, 0, WIDTH, 0, line, WIDTH, 1)
            for (x in pixels.indices) pixels[x] = if (pixels[x] == Color.WHITE) Color.WHITE else Color.BLACK
            cropped.setPixels(pixels, 0, WIDTH, 0, line, WIDTH, 1)
        }
        return cropped
    }
}
