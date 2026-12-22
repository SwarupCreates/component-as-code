package com.swarupcreates.componentascode

import android.content.*
import android.net.Uri
import android.util.Base64
import android.webkit.WebView
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.json.JSONObject

class MainActivity : TauriActivity() {
    override val handleBackNavigation = true
    private var pending: ByteArray? = null
    private fun failure() = runOnUiThread {
        Toast.makeText(this, "Unable to complete file or clipboard action", Toast.LENGTH_LONG).show()
    }
    private val save = registerForActivityResult(ActivityResultContracts.CreateDocument("application/octet-stream")) { uri ->
        val bytes = pending
        pending = null
        if (uri != null) Thread {
            runCatching {
                requireNotNull(contentResolver.openOutputStream(uri, "wt")).use { it.write(requireNotNull(bytes)) }
            }.onFailure { failure() }
        }.start()
    }

    override fun onWebViewCreate(webView: WebView) {
        super.onWebViewCreate(webView)
        ViewCompat.setOnApplyWindowInsetsListener(webView) { view, insets ->
            val mask = WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.ime()
            val edge = insets.getInsets(mask)
            view.setPadding(edge.left, edge.top, edge.right, edge.bottom)
            insets
        }
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) return
        WebViewCompat.addWebMessageListener(webView, "cacMobile", setOf("https://tauri.localhost")) { _, message, _, main, _ ->
            if (main) runCatching {
                val request = JSONObject(requireNotNull(message.data))
                val data = request.getString("data")
                when (request.getString("action")) {
                    "open" -> {
                        val url = Uri.parse(data)
                        require(url.scheme == "https" && !url.host.isNullOrEmpty())
                        startActivity(Intent(Intent.ACTION_VIEW, url))
                    }
                    "copy" -> getSystemService(ClipboardManager::class.java).setPrimaryClip(ClipData.newPlainText("CAC", data))
                    "save" -> {
                        val name = request.getString("name")
                        require(name.matches(Regex("""[\w$ -]+\.(tsx|jsx|zip)""")) && pending == null && data.length <= 69905068)
                        pending = Base64.decode(data, Base64.NO_WRAP)
                        try { save.launch(name) } catch (e: Exception) { pending = null; throw e }
                    }
                    else -> error("Unknown operation")
                }
            }.onFailure { failure() }
        }
    }
}
