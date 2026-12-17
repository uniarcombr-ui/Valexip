package br.com.meuvalepix.app

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Typeface
import com.google.zxing.BarcodeFormat
import com.google.zxing.EncodeHintType
import com.google.zxing.qrcode.QRCodeWriter
import org.json.JSONObject

/**
 * Renderiza o mesmo conteúdo apresentado no comprovante do cupom na tela.
 * A impressão contém somente informações do cupom e QR Code, nunca controles da interface.
 */
object CouponBitmapGenerator {
    private const val WIDTH = 384
    private const val QR_SIZE = 240
    private const val SIDE_MARGIN = 18f

    private fun textPaint(size: Float, bold: Boolean = false) = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.BLACK
        textSize = size
        textAlign = Paint.Align.CENTER
        typeface = Typeface.create("sans-serif", if (bold) Typeface.BOLD else Typeface.NORMAL)
        isSubpixelText = true
    }

    private fun wrap(value: String, paint: Paint, maxWidth: Float): List<String> {
        val words = value.trim().split(Regex("\\s+")).filter { it.isNotBlank() }
        if (words.isEmpty()) return emptyList()
        val lines = mutableListOf<String>()
        var current = ""
        for (word in words) {
            val candidate = if (current.isEmpty()) word else "$current $word"
            if (current.isNotEmpty() && paint.measureText(candidate) > maxWidth) {
                lines += current
                current = word
            } else {
                current = candidate
            }
        }
        if (current.isNotEmpty()) lines += current
        return lines
    }

    fun fromCouponJson(json: String): Bitmap {
        require(json.isNotBlank() && json.length <= 10_000) { "Dados do cupom inválidos." }
        val data = JSONObject(json)
        val code = data.optString("code").take(40)
        val url = data.optString("url").take(2_000)
        val storeName = data.optString("storeName", "Loja participante").take(120)
        require(code.isNotBlank() && url.startsWith("https://")) {
            "QR Code do cupom inválido."
        }

        val qrMatrix = QRCodeWriter().encode(
            url,
            BarcodeFormat.QR_CODE,
            QR_SIZE,
            QR_SIZE,
            mapOf(EncodeHintType.MARGIN to 2)
        )
        val qr = Bitmap.createBitmap(QR_SIZE, QR_SIZE, Bitmap.Config.ARGB_8888)
        val row = IntArray(QR_SIZE)
        for (y in 0 until QR_SIZE) {
            for (x in 0 until QR_SIZE) row[x] = if (qrMatrix[x, y]) Color.BLACK else Color.WHITE
            qr.setPixels(row, 0, QR_SIZE, 0, y, QR_SIZE, 1)
        }

        val lines = mutableListOf<Pair<String, Pair<Float, Boolean>>>()
        lines += "MEU VALE PIX" to (27f to true)
        lines += "Loja: $storeName" to (17f to false)
        lines += code to (19f to true)
        lines += "Você está concorrendo a um prêmio em mercadorias ou Pix. Em breve ocorrerá o sorteio. Acompanhe pelo QR Code." to (16f to false)

        var estimatedHeight = 24f + QR_SIZE + 28f
        for ((value, style) in lines) {
            val p = textPaint(style.first, style.second)
            estimatedHeight += wrap(value, p, WIDTH - SIDE_MARGIN * 2).size * (style.first + 7f) + 9f
        }
        val bitmap = Bitmap.createBitmap(WIDTH, estimatedHeight.toInt().coerceAtLeast(500), Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)
        canvas.drawColor(Color.WHITE)
        var y = 18f

        fun drawCentered(value: String, size: Float, bold: Boolean, gapAfter: Float = 5f) {
            val p = textPaint(size, bold)
            for (part in wrap(value, p, WIDTH - SIDE_MARGIN * 2)) {
                y += p.textSize
                canvas.drawText(part, WIDTH / 2f, y, p)
                y += 5f
            }
            y += gapAfter
        }

        drawCentered("MEU VALE PIX", 27f, true, 1f)
        drawCentered("Loja: $storeName", 17f, false, 4f)

        val qrPaint = Paint().apply { isFilterBitmap = false; isAntiAlias = false }
        canvas.drawBitmap(qr, (WIDTH - QR_SIZE) / 2f, y, qrPaint)
        y += QR_SIZE + 10f
        qr.recycle()

        drawCentered(code, 19f, true, 6f)
        drawCentered("Você está concorrendo a um prêmio em mercadorias ou Pix. Em breve ocorrerá o sorteio. Acompanhe pelo QR Code.", 16f, true, 8f)

        // Margem de segurança após o aviso: mantém o texto afastado da área de corte
        // em impressoras térmicas de 58 mm, que podem avançar o papel alguns milímetros.
        val finalHeight = (y + 120f).toInt()
        val cropped = Bitmap.createBitmap(bitmap, 0, 0, WIDTH, finalHeight.coerceAtMost(bitmap.height))
        bitmap.recycle()
        return cropped
    }

}
