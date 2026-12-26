package br.com.meuvalepix.app

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.os.Bundle
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import android.view.View
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AlertDialog
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.lifecycle.lifecycleScope
import com.google.android.material.floatingactionbutton.FloatingActionButton
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    companion object {
        private const val SITE_URL = "https://meuvalepix.com.br"
        private const val CASHIER_LOGIN_URL = "$SITE_URL/cashier-app-login"
        private const val EVENTS_LOGIN_URL = "$SITE_URL/events/login"
    }

    private lateinit var webView: WebView
    private lateinit var printer: BluetoothPrinterManager
    private lateinit var printerButton: FloatingActionButton
    private var openPrinterMenuAfterPermission = false
    private var fileChooserCallback: ValueCallback<Array<Uri>>? = null
    private var pendingCameraRequest: android.webkit.PermissionRequest? = null

    private val permissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { results ->
        if (results.values.all { it }) {
            lifecycleScope.launch { printer.reconnectSaved() }
            if (openPrinterMenuAfterPermission) showPrinterMenu()
            openPrinterMenuAfterPermission = false
        } else {
            openPrinterMenuAfterPermission = false
            toast("Permita o Bluetooth para conectar e imprimir cupons.")
        }
    }

    private val cameraPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        val request = pendingCameraRequest
        pendingCameraRequest = null
        if (request != null) {
            if (granted && request.resources.contains(android.webkit.PermissionRequest.RESOURCE_VIDEO_CAPTURE)) {
                request.grant(arrayOf(android.webkit.PermissionRequest.RESOURCE_VIDEO_CAPTURE))
            } else {
                request.deny()
                toast("Permita o acesso à câmera nas configurações do Android para ler o QR Code do recibo.")
            }
        }
    }

    private val filePicker = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val uris = if (result.resultCode == RESULT_OK && result.data != null) {
            WebChromeClient.FileChooserParams.parseResult(result.resultCode, result.data)
        } else null
        fileChooserCallback?.onReceiveValue(uris)
        fileChooserCallback = null
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        WindowInsetsControllerCompat(window, window.decorView).apply {
            hide(WindowInsetsCompat.Type.systemBars())
            systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        }
        setContentView(R.layout.activity_main)
        printer = BluetoothPrinterManager(this)
        webView = findViewById(R.id.cashierWebView)
        printerButton = findViewById(R.id.printerButton)
        configureWebView()
        printerButton.setOnClickListener { requestBluetoothPermissions(autoOpenMenu = true) }
        // The app always starts at the dedicated CASHIER-only login.
        AlertDialog.Builder(this)
            .setTitle("APE — Área de operação")
            .setItems(arrayOf("Meu Vale Pix", "Eventos e Sorteios")) { _, selected ->
                webView.loadUrl(if (selected == 0) CASHIER_LOGIN_URL else EVENTS_LOGIN_URL)
            }
            .setCancelable(false)
            .show()

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                val current = runCatching { Uri.parse(webView.url ?: CASHIER_LOGIN_URL) }.getOrNull()
                if (webView.canGoBack() && current?.let(::isAllowedUrl) == true) {
                    webView.goBack()
                } else {
                    toast("O Meu Vale Pix permanece na área operacional.")
                }
            }
        })

        // Do not request Bluetooth permission during login/startup. Reconnect silently only
        // when the permission was already granted; the operator can configure the printer explicitly.
        if (requiredBluetoothPermissions().all { checkSelfPermission(it) == PackageManager.PERMISSION_GRANTED }) {
            lifecycleScope.launch { printer.reconnectSaved() }
        }
    }

    private fun configureWebView() {
        webView.settings.javaScriptEnabled = true
        webView.settings.domStorageEnabled = true
        webView.settings.allowFileAccess = false
        webView.settings.allowContentAccess = true
        webView.settings.javaScriptCanOpenWindowsAutomatically = false
        webView.settings.setSupportMultipleWindows(false)
        webView.settings.loadsImagesAutomatically = true
        webView.addJavascriptInterface(AndroidPrinterBridge(), "AndroidPrinter")
        webView.webViewClient = object : WebViewClient() {
            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                view?.evaluateJavascript("document.documentElement.classList.add('is-apk','is-android');", null)
                val pageUri = runCatching { url?.let { Uri.parse(it) } }.getOrNull()
                val pagePath = pageUri?.path
                val isCashierWorkspace = pagePath == "/cashier" && pageUri.getQueryParameter("app") == "1"
                val isEventsWorkspace = pagePath == "/events/operator"
                printerButton.visibility = if (pagePath == "/cashier-app-login" || pagePath == "/events/login" || isCashierWorkspace || isEventsWorkspace) View.VISIBLE else View.GONE
                view?.evaluateJavascript("""
                    (function () {
                      function allowed(value) {
                        try {
                          var url = new URL(value, window.location.href);
                          if (url.origin !== window.location.origin) return false;
                          var path = url.pathname.replace(/\/+$/, '');
                          return path === '/cashier-app-login' || path === '/events/login' || path === '/events/operator' || path === '/events/change-password' ||
                            (path === '/cashier' && url.searchParams.get('app') === '1') ||
                            (path === '/change-password' && url.searchParams.get('app') === '1');
                        } catch (_) { return false; }
                      }
                      document.addEventListener('click', function (event) {
                        var link = event.target && event.target.closest ? event.target.closest('a[href]') : null;
                        if (link && !allowed(link.href)) {
                          event.preventDefault();
                          event.stopImmediatePropagation();
                        }
                      }, true);
                      var originalPushState = history.pushState;
                      history.pushState = function (state, title, url) {
                        if (url != null && !allowed(url)) return;
                        return originalPushState.apply(this, arguments);
                      };
                      var originalReplaceState = history.replaceState;
                      history.replaceState = function (state, title, url) {
                        if (url != null && !allowed(url)) return;
                        return originalReplaceState.apply(this, arguments);
                      };
                      window.addEventListener('popstate', function () {
                        if (!allowed(window.location.href)) window.location.replace('https://meuvalepix.com.br/cashier-app-login');
                      });
                    })();
                """.trimIndent(), null)
            }

            override fun doUpdateVisitedHistory(view: WebView?, url: String?, isReload: Boolean) {
                super.doUpdateVisitedHistory(view, url, isReload)
                val uri = runCatching { Uri.parse(url) }.getOrNull() ?: return
                if (!isAllowedUrl(uri)) {
                    view?.post { view.loadUrl(CASHIER_LOGIN_URL) }
                }
            }

            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                val uri = request?.url ?: return true
                return !isAllowedUrl(uri)
            }

            @Suppress("DEPRECATION")
            override fun shouldOverrideUrlLoading(view: WebView?, url: String?): Boolean {
                val uri = runCatching { Uri.parse(url) }.getOrNull() ?: return true
                return !isAllowedUrl(uri)
            }
        }
        webView.webChromeClient = object : WebChromeClient() {
            override fun onPermissionRequest(request: android.webkit.PermissionRequest?) {
                runOnUiThread {
                    val cameraRequest = request ?: return@runOnUiThread
                    val origin = cameraRequest.origin
                    val siteHost = Uri.parse(SITE_URL).host
                    val requestsCamera = cameraRequest.resources.contains(
                        android.webkit.PermissionRequest.RESOURCE_VIDEO_CAPTURE
                    )
                    if (origin.scheme != "https" || !origin.host.equals(siteHost, ignoreCase = true) || !requestsCamera) {
                        cameraRequest.deny()
                        return@runOnUiThread
                    }
                    if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                        cameraRequest.grant(arrayOf(android.webkit.PermissionRequest.RESOURCE_VIDEO_CAPTURE))
                    } else {
                        pendingCameraRequest?.deny()
                        pendingCameraRequest = cameraRequest
                        cameraPermissionLauncher.launch(Manifest.permission.CAMERA)
                    }
                }
            }

            override fun onPermissionRequestCanceled(request: android.webkit.PermissionRequest?) {
                if (pendingCameraRequest == request) pendingCameraRequest = null
            }

            override fun onShowFileChooser(
                webView: WebView?,
                callback: ValueCallback<Array<Uri>>?,
                params: FileChooserParams?
            ): Boolean {
                fileChooserCallback?.onReceiveValue(null)
                fileChooserCallback = callback
                return try {
                    filePicker.launch(params?.createIntent()
                        ?: Intent(Intent.ACTION_GET_CONTENT).apply { type = "*/*" })
                    true
                } catch (_: Exception) {
                    fileChooserCallback = null
                    false
                }
            }
        }
    }

    /**
     * Restrict document navigation, not the site's network/API layer.
     * Fetch/XHR, payment callbacks, image assets and cashier APIs continue to
     * work because they are subresource requests, not top-level navigation.
     */
    private fun isAllowedUrl(uri: Uri): Boolean {
        if (!uri.scheme.equals("https", ignoreCase = true) ||
            !uri.host.equals(Uri.parse(SITE_URL).host, ignoreCase = true)
        ) return false

        return when (uri.path?.trimEnd('/')) {
            "/cashier-app-login", "/events/login", "/events/operator", "/events/change-password" -> true
            "/cashier" -> uri.getQueryParameter("app") == "1"
            "/change-password" -> uri.getQueryParameter("app") == "1"
            else -> false
        }
    }

    private fun requiredBluetoothPermissions(): Array<String> = when {
        Build.VERSION.SDK_INT >= Build.VERSION_CODES.S ->
            arrayOf(Manifest.permission.BLUETOOTH_CONNECT)
        else -> emptyArray()
    }

    private fun requestBluetoothPermissions(autoOpenMenu: Boolean = true) {
        openPrinterMenuAfterPermission = autoOpenMenu
        val missing = requiredBluetoothPermissions().filter {
            checkSelfPermission(it) != PackageManager.PERMISSION_GRANTED
        }
        if (missing.isNotEmpty()) {
            permissionLauncher.launch(missing.toTypedArray())
        } else {
            lifecycleScope.launch { printer.reconnectSaved() }
            if (autoOpenMenu) showPrinterMenu()
            openPrinterMenuAfterPermission = false
        }
    }

    private fun showPrinterMenu() {
        val options = arrayOf(
            "Emparelhar nova impressora",
            "Selecionar impressora pareada",
            "Ver status da impressora"
        )
        AlertDialog.Builder(this)
            .setTitle("Impressora Bluetooth")
            .setItems(options) { _, index ->
                when (index) {
                    0 -> {
                        toast("Nas configurações Bluetooth, selecione a impressora. Depois volte aqui para conectá-la.")
                        runCatching { startActivity(Intent(Settings.ACTION_BLUETOOTH_SETTINGS)) }
                            .onFailure { toast("Não foi possível abrir as configurações Bluetooth.") }
                    }
                    1 -> showPrinterPicker()
                    2 -> toast(printer.savedPrinterName()?.let { "Impressora: $it" }
                        ?: "Nenhuma impressora selecionada.")
                }
            }
            .setNegativeButton("Fechar", null)
            .show()
    }

    private fun showPrinterPicker() {
        lifecycleScope.launch {
            try {
                val devices = printer.pairedDevices()
                if (devices.isEmpty()) {
                    toast("Nenhuma impressora pareada. Pareie a impressora nas configurações Bluetooth do Android.")
                    return@launch
                }
                val labels = devices.map { "${it.name}  •  ${it.address}" }.toTypedArray()
                AlertDialog.Builder(this@MainActivity)
                    .setTitle("Selecionar impressora")
                    .setItems(labels) { _, index ->
                        lifecycleScope.launch {
                            try {
                                val name = printer.connect(devices[index].address)
                                toast("Conectado: $name")
                            } catch (error: Exception) {
                                toast(error.message ?: "Não foi possível conectar à impressora.")
                            }
                        }
                    }
                    .setNegativeButton("Cancelar", null)
                    .show()
            } catch (error: Exception) {
                toast(error.message ?: "Falha ao consultar impressoras.")
            }
        }
    }

    inner class AndroidPrinterBridge {
        @JavascriptInterface
        fun imprimirReciboJson(json: String, requestId: String) {
            val safeRequestId = requestId.filter { it.isLetterOrDigit() || it == '-' || it == '_' }.take(64)
            runOnUiThread {
                if (json.isBlank() || json.length > 30_000 || safeRequestId.isBlank()) {
                    toast("Dados do recibo inválidos.")
                    return@runOnUiThread
                }
                lifecycleScope.launch {
                    var bitmap: android.graphics.Bitmap? = null
                    var success = false
                    var failure = "Falha ao gerar ou imprimir o recibo."
                    try {
                        toast("Imprimindo duas vias do comprovante...")
                        for (copyLabel in listOf("VIA DO CLIENTE", "VIA DA LOJA")) {
                            bitmap = ReceiptBitmapGenerator.fromPayoutReceiptJson(json, copyLabel)
                            printer.printBitmap(bitmap, 384)
                            bitmap.recycle()
                            bitmap = null
                        }
                        success = true
                        toast("Duas vias enviadas à impressora.")
                    } catch (error: Exception) {
                        failure = error.message ?: failure
                        toast(failure)
                    } finally {
                        bitmap?.recycle()
                        val successLiteral = if (success) "true" else "false"
                        val errorLiteral = org.json.JSONObject.quote(failure)
                        webView.evaluateJavascript(
                            "window.dispatchEvent(new CustomEvent('mvp:receipt-print-result',{detail:{requestId:'$safeRequestId',success:$successLiteral,error:$errorLiteral}}));",
                            null
                        )
                    }
                }
            }
        }

        @JavascriptInterface
        fun imprimirCupomJson(json: String, requestId: String) {
            val safeRequestId = requestId.filter { it.isLetterOrDigit() || it == '-' || it == '_' }.take(64)
            runOnUiThread {
                if (json.isBlank() || json.length > 10_000 || safeRequestId.isBlank()) {
                    toast("Dados do cupom inválidos.")
                    return@runOnUiThread
                }
                lifecycleScope.launch {
                    var bitmap: android.graphics.Bitmap? = null
                    var success = false
                    var failure = "Falha ao gerar ou imprimir o cupom."
                    try {
                        val couponBitmap = CouponBitmapGenerator.fromCouponJson(json)
                        bitmap = couponBitmap
                        printer.printBitmap(couponBitmap, 384)
                        success = true
                        toast("Cupom enviado à impressora.")
                    } catch (error: Exception) {
                        failure = error.message ?: failure
                        toast(failure)
                    } finally {
                        bitmap?.recycle()
                        val successLiteral = if (success) "true" else "false"
                        val errorLiteral = org.json.JSONObject.quote(failure)
                        webView.evaluateJavascript(
                            "window.dispatchEvent(new CustomEvent('mvp:coupon-print-result',{detail:{requestId:'$safeRequestId',success:$successLiteral,error:$errorLiteral}}));",
                            null
                        )
                    }
                }
            }
        }

        @JavascriptInterface
        fun imprimirTituloEventoJson(json: String, requestId: String) {
            val safeRequestId = requestId.filter { it.isLetterOrDigit() || it == '-' || it == '_' }.take(64)
            runOnUiThread {
                if (json.isBlank() || json.length > 10_000 || safeRequestId.isBlank()) {
                    toast("Dados do título inválidos.")
                    return@runOnUiThread
                }
                lifecycleScope.launch {
                    var bitmap: android.graphics.Bitmap? = null
                    var success = false
                    var failure = "Falha ao gerar ou imprimir o título."
                    try {
                        bitmap = EventTitleBitmapGenerator.fromJson(json, this@MainActivity)
                        printer.printBitmap(bitmap, 384)
                        success = true
                        toast("Título enviado à impressora.")
                    } catch (error: Exception) {
                        failure = error.message ?: failure
                        toast(failure)
                    } finally {
                        bitmap?.recycle()
                        val successLiteral = if (success) "true" else "false"
                        val errorLiteral = org.json.JSONObject.quote(failure)
                        webView.evaluateJavascript("window.dispatchEvent(new CustomEvent('ape:event-title-print-result',{detail:{requestId:'$safeRequestId',success:$successLiteral,error:$errorLiteral}}));", null)
                    }
                }
            }
        }

        @JavascriptInterface
        fun colunas(): Int = printer.paperColumns()

        @JavascriptInterface
        fun status(): String = printer.savedPrinterName() ?: "Impressora não selecionada"
    }

    private fun toast(message: String) =
        Toast.makeText(this, message, Toast.LENGTH_SHORT).show()

    override fun onDestroy() {
        fileChooserCallback?.onReceiveValue(null)
        pendingCameraRequest?.deny()
        pendingCameraRequest = null
        webView.removeJavascriptInterface("AndroidPrinter")
        webView.destroy()
        super.onDestroy()
    }
}
