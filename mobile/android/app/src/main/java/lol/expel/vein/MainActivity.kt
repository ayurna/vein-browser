package lol.expel.vein

import android.annotation.SuppressLint
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.inputmethod.EditorInfo
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ProgressBar
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import java.io.ByteArrayInputStream
import java.net.URLEncoder

class MainActivity : AppCompatActivity() {
    private lateinit var rootLayout: LinearLayout
    private lateinit var toolbar: LinearLayout
    private lateinit var bottomBar: LinearLayout
    private lateinit var urlInput: EditText
    private lateinit var webView: WebView
    private lateinit var progressBar: ProgressBar
    private val navButtons = mutableListOf<Button>()
    private val homeUrl = "file:///android_asset/home.html"
    private var darkMode = true
    private val adHosts = listOf(
        "doubleclick.net", "googlesyndication.com", "googleadservices.com", "google-analytics.com",
        "googletagmanager.com", "adnxs.com", "criteo.com", "taboola.com", "outbrain.com",
        "mgid.com", "pubmatic.com", "rubiconproject.com", "openx.net", "amazon-adsystem.com",
        "scorecardresearch.com", "hotjar.com", "popads.net", "popcash.net", "propellerads.com",
        "adsterra.com", "exoclick.com", "juicyads.com", "trafficjunky.com", "clickadu.com",
        "monetag.com", "adroll.com", "moatads.com", "adform.net", "media.net", "coinhive.com",
        "ads-fa.spotify.com", "analytics.spotify.com", "adeventtracker.spotify.com",
        "pixel.spotify.com", "log.spotify.com", "log2.spotify.com", "crashdump.spotify.com"
    )

    private fun isAdUrl(url: String): Boolean {
        val low = url.lowercase()
        return adHosts.any { low.contains(it) }
            || low.contains("/pagead/")
            || low.contains("/adserver/")
            || low.contains("/api/stats/ads")
            || low.contains("/audio-ads/")
            || low.contains("/video-ads/")
            || low.contains("/ad-logic/")
            || low.contains("spclient.wg.spotify.com/ads/")
    }

    private inner class NativeBridge {
        @JavascriptInterface
        fun setTheme(mode: String) {
            runOnUiThread {
                darkMode = mode != "light"
                applyChromeTheme()
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val prefs = getSharedPreferences("vein", MODE_PRIVATE)
        darkMode = prefs.getString("theme", "dark") != "light"

        rootLayout = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        }

        toolbar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(16, 16, 16, 12)
        }

        urlInput = EditText(this).apply {
            hint = "Search or enter URL"
            inputType = InputType.TYPE_TEXT_VARIATION_URI
            imeOptions = EditorInfo.IME_ACTION_GO
            setSingleLine(true)
            setPadding(24, 16, 24, 16)
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
            setOnEditorActionListener { _, actionId, _ ->
                if (actionId == EditorInfo.IME_ACTION_GO || actionId == EditorInfo.IME_ACTION_DONE) {
                    navigate(text.toString())
                    true
                } else {
                    false
                }
            }
        }

        val themeBtn = makeButton("T") {
            darkMode = !darkMode
            prefs.edit().putString("theme", if (darkMode) "dark" else "light").apply()
            applyChromeTheme()
            webView.evaluateJavascript(
                "localStorage.setItem('veinMobileTheme','${if (darkMode) "dark" else "light"}');document.body.classList.toggle('light',${!darkMode});",
                null
            )
        }

        toolbar.addView(urlInput)
        toolbar.addView(themeBtn)

        progressBar = ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply {
            max = 100
            visibility = View.GONE
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 6)
        }

        webView = WebView(this).apply {
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f)
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.databaseEnabled = true
            settings.loadWithOverviewMode = true
            settings.useWideViewPort = true
            settings.setSupportZoom(true)
            settings.builtInZoomControls = true
            settings.displayZoomControls = false
            settings.mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
            addJavascriptInterface(NativeBridge(), "VeinNative")
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
                    if (isAdUrl(request.url.toString())) {
                        return WebResourceResponse("text/plain", "utf-8", ByteArrayInputStream(ByteArray(0)))
                    }
                    return super.shouldInterceptRequest(view, request)
                }

                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                    val uri = request.url
                    return if (uri.scheme == "http" || uri.scheme == "https" || uri.scheme == "file") {
                        false
                    } else {
                        try {
                            startActivity(Intent(Intent.ACTION_VIEW, uri))
                        } catch (_: Exception) {}
                        true
                    }
                }

                override fun onPageFinished(view: WebView, url: String) {
                    urlInput.setText(if (url == homeUrl) "" else url)
                    if (url != homeUrl) {
                        val mode = if (darkMode) "dark" else "light"
                        val js = "(function(){var m='$mode';document.documentElement.style.colorScheme=m;var h=(location.hostname||'').toLowerCase();if(h==='github.com'||h.endsWith('.github.com')){document.documentElement.setAttribute('data-color-mode',m);document.documentElement.setAttribute('data-dark-theme',m);document.documentElement.setAttribute('data-light-theme',m);return;}if(h==='www.youtube.com'||h==='youtube.com'){if(m==='dark')document.documentElement.setAttribute('dark','');else document.documentElement.removeAttribute('dark');return;}var s=document.getElementById('vein-t');if(s)s.remove();var b=getComputedStyle(document.body||document.documentElement).backgroundColor||'';var r=b.match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)/i);var lum=r?(0.2126*r[1]+0.7152*r[2]+0.0722*r[3])/255:1;if((m==='dark'&&lum>0.62)||(m==='light'&&lum<0.24)){s=document.createElement('style');s.id='vein-t';s.textContent='html{filter:invert(0.92) hue-rotate(180deg)!important;}img,video,picture,canvas,svg image{filter:invert(1) hue-rotate(180deg)!important;}';(document.head||document.documentElement).appendChild(s);}})();"
                        view.evaluateJavascript(js, null)
                    }
                }
            }
            webChromeClient = object : WebChromeClient() {
                override fun onProgressChanged(view: WebView, newProgress: Int) {
                    progressBar.visibility = if (newProgress < 100) View.VISIBLE else View.GONE
                    progressBar.progress = newProgress
                }
            }
        }

        bottomBar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER
            setPadding(12, 8, 12, 12)
        }
        bottomBar.addView(makeBarButton("<") { if (webView.canGoBack()) webView.goBack() })
        bottomBar.addView(makeBarButton(">") { if (webView.canGoForward()) webView.goForward() })
        bottomBar.addView(makeBarButton("HOME") { webView.loadUrl(homeUrl) })
        bottomBar.addView(makeBarButton("R") { webView.reload() })
        bottomBar.addView(makeBarButton("EXPEL") { webView.loadUrl("https://expel.lol") })

        rootLayout.addView(toolbar)
        rootLayout.addView(progressBar)
        rootLayout.addView(webView)
        rootLayout.addView(bottomBar)
        setContentView(rootLayout)

        applyChromeTheme()

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webView.canGoBack()) webView.goBack() else finish()
            }
        })

        val initialUrl = intent?.data?.toString()
        if (!initialUrl.isNullOrBlank()) {
            webView.loadUrl(initialUrl)
        } else {
            webView.loadUrl(homeUrl)
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        val uri: Uri? = intent.data
        if (uri != null) {
            webView.loadUrl(uri.toString())
        }
    }

    private fun makeButton(label: String, action: () -> Unit): Button {
        return Button(this).apply {
            text = label
            isAllCaps = false
            setOnClickListener { action() }
            navButtons.add(this)
        }
    }

    private fun makeBarButton(label: String, action: () -> Unit): Button {
        return Button(this).apply {
            text = label
            isAllCaps = false
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
            setOnClickListener { action() }
            navButtons.add(this)
        }
    }

    private fun navigate(raw: String) {
        val q = raw.trim()
        if (q.isEmpty()) return
        val url = when {
            q.startsWith("http://") || q.startsWith("https://") -> q
            q.contains(".") && !q.contains(" ") -> "https://$q"
            else -> "https://duckduckgo.com/?q=${URLEncoder.encode(q, "UTF-8")}"
        }
        webView.loadUrl(url)
    }

    private fun applyChromeTheme() {
        val bg = if (darkMode) Color.parseColor("#07090d") else Color.parseColor("#ffffff")
        val fg = if (darkMode) Color.parseColor("#f5f8ff") else Color.parseColor("#0a0c10")
        val field = if (darkMode) Color.parseColor("#12161e") else Color.parseColor("#f2f4f8")
        val hint = if (darkMode) Color.parseColor("#8fa1be") else Color.parseColor("#64748b")
        rootLayout.setBackgroundColor(bg)
        toolbar.setBackgroundColor(bg)
        bottomBar.setBackgroundColor(bg)
        urlInput.setBackgroundColor(field)
        urlInput.setTextColor(fg)
        urlInput.setHintTextColor(hint)
        webView.setBackgroundColor(bg)
        window.statusBarColor = bg
        window.navigationBarColor = bg
        navButtons.forEach {
            it.setBackgroundColor(Color.TRANSPARENT)
            it.setTextColor(fg)
        }
    }
}
