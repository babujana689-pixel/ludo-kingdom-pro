package com.ludoaddapro.app

import android.Manifest
import android.annotation.SuppressLint
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import com.google.android.gms.ads.AdError
import com.google.android.gms.ads.AdRequest
import com.google.android.gms.ads.FullScreenContentCallback
import com.google.android.gms.ads.LoadAdError
import com.google.android.gms.ads.MobileAds
import com.google.android.gms.ads.RequestConfiguration
import com.google.android.gms.ads.rewarded.RewardedAd
import com.google.android.gms.ads.rewarded.RewardedAdLoadCallback
import com.google.android.gms.ads.rewarded.ServerSideVerificationOptions
import org.json.JSONObject

class MainActivity : AppCompatActivity() {

    companion object {
        private const val TAG = "LudoAddaAdBridge"
        private const val TRUSTED_ORIGIN = "https://babujana689-pixel.github.io"
        private const val TRUSTED_GAME_URL = "https://babujana689-pixel.github.io/ludo-kingdom-pro/"
        private const val TRUSTED_PATH_PREFIX = "/ludo-kingdom-pro"
        private const val AD_LOAD_TIMEOUT_MS = 15000L

        // Official Google AdMob Rewarded Test Ad Unit ID (Test Ads Only)
        private const val REWARDED_TEST_AD_UNIT_ID = "ca-app-pub-3940256099942544/5224354917"
    }

    private lateinit var webView: WebView
    private val mainHandler = Handler(Looper.getMainLooper())

    @Volatile
    private var isMobileAdsInitialized = false
    private var rewardedAd: RewardedAd? = null
    private var isLoadingAd = false
    private var earnedInCurrentSession = false
    private var activeSessionUid: String = ""
    private var activeSessionId: String = ""
    private var pendingLoadAfterInit: Boolean = false
    private var pendingShowUid: String? = null
    private var pendingShowCustomData: String? = null
    private var pendingPermissionRequest: PermissionRequest? = null

    private val adLoadTimeoutRunnable = Runnable {
        if (isLoadingAd && rewardedAd == null) {
            Log.w(TAG, "Rewarded ad load timed out after ${AD_LOAD_TIMEOUT_MS}ms")
            isLoadingAd = false
            val hadPendingShow = !pendingShowUid.isNullOrBlank() || !pendingShowCustomData.isNullOrBlank()
            resetSessionState()
            val timeoutMsg = "Ad Not Available (Load Timeout)"
            emitNativeAdError(timeoutMsg)
            notifyWeb(
                "onRewardedAdFailed",
                JSONObject()
                    .put("reason", "load_timeout")
                    .put("code", -1)
                    .put("message", timeoutMsg)
            )
            if (!hadPendingShow) {
                emitNativeAdStatus("idle")
            }
        }
    }

    private val audioPermissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
            val req = pendingPermissionRequest
            pendingPermissionRequest = null
            if (req != null) {
                if (granted) {
                    req.grant(req.resources)
                } else {
                    req.deny()
                }
            }
        }

    private fun isTrustedGameUrl(rawUrl: String?): Boolean {
        if (rawUrl.isNullOrBlank()) return false
        return try {
            val uri = Uri.parse(rawUrl.trim())
            val scheme = uri.scheme?.lowercase() ?: return false
            val host = uri.host?.lowercase() ?: return false
            val path = uri.path ?: ""
            scheme == "https" &&
                host == "babujana689-pixel.github.io" &&
                (path == TRUSTED_PATH_PREFIX || path.startsWith("$TRUSTED_PATH_PREFIX/"))
        } catch (_: Exception) {
            false
        }
    }

    private fun isWebViewOnTrustedDomain(): Boolean {
        if (!::webView.isInitialized) return false
        val currentUrl = webView.url
        return isTrustedGameUrl(currentUrl)
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        webView = findViewById(R.id.webView)
        setupWebView()
        webView.loadUrl(TRUSTED_GAME_URL)
        initializeMobileAdsSdk()
    }

    private fun initializeMobileAdsSdk() {
        val requestConfig = RequestConfiguration.Builder()
            .setTagForChildDirectedTreatment(
                RequestConfiguration.TAG_FOR_CHILD_DIRECTED_TREATMENT_UNSPECIFIED
            )
            .build()
        MobileAds.setRequestConfiguration(requestConfig)

        if (isMobileAdsInitialized) {
            loadRewardedAd(activeSessionUid, activeSessionId)
            return
        }

        MobileAds.initialize(this) { initializationStatus ->
            runOnUiThread {
                isMobileAdsInitialized = true
                Log.d(TAG, "MobileAds initialized: ${initializationStatus.adapterStatusMap.keys}")
                val shouldLoad = pendingLoadAfterInit ||
                    (!pendingShowUid.isNullOrBlank() && !pendingShowCustomData.isNullOrBlank()) ||
                    rewardedAd == null
                pendingLoadAfterInit = false
                if (shouldLoad && rewardedAd == null) {
                    loadRewardedAd(activeSessionUid, activeSessionId)
                }
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun setupWebView() {
        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            mediaPlaybackRequiresUserGesture = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            cacheMode = WebSettings.LOAD_DEFAULT
            setSupportMultipleWindows(false)
            userAgentString = "$userAgentString LudoAddaProAndroid/1.0"
        }

        webView.addJavascriptInterface(LudoAdBridge(), "LudoAdBridge")

        webView.webChromeClient = object : WebChromeClient() {
            override fun onPermissionRequest(request: PermissionRequest?) {
                if (request == null) return
                if (!isWebViewOnTrustedDomain()) {
                    request.deny()
                    return
                }
                val wantsAudio = request.resources.contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE)
                if (!wantsAudio) {
                    request.deny()
                    return
                }

                val hasAudioPerm = ContextCompat.checkSelfPermission(
                    this@MainActivity,
                    Manifest.permission.RECORD_AUDIO
                ) == PackageManager.PERMISSION_GRANTED

                if (hasAudioPerm) {
                    request.grant(request.resources)
                } else {
                    pendingPermissionRequest = request
                    audioPermissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
                }
            }
        }

        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(
                view: WebView?,
                request: WebResourceRequest?
            ): Boolean {
                val targetUrl = request?.url?.toString() ?: return true
                if (isTrustedGameUrl(targetUrl)) {
                    return false
                }
                try {
                    val uri = Uri.parse(targetUrl)
                    if (uri.scheme == "https" || uri.scheme == "http") {
                        val intent = Intent(Intent.ACTION_VIEW, uri)
                        startActivity(intent)
                    }
                } catch (_: Exception) {
                }
                return true
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                if (isTrustedGameUrl(url)) {
                    if (isMobileAdsInitialized) {
                        loadRewardedAd(activeSessionUid, activeSessionId)
                    } else {
                        pendingLoadAfterInit = true
                        initializeMobileAdsSdk()
                    }
                }
            }
        }
    }

    private fun evalJs(script: String) {
        runOnUiThread {
            if (!::webView.isInitialized) return@runOnUiThread
            if (!isWebViewOnTrustedDomain()) return@runOnUiThread
            webView.evaluateJavascript(script, null)
        }
    }

    private fun emitNativeAdStatus(status: String) {
        val safeStatus = JSONObject.quote(status)
        evalJs("window.onNativeRewardedAdStatus && window.onNativeRewardedAdStatus($safeStatus);")
    }

    private fun emitNativeAdEarned() {
        earnedInCurrentSession = true
        evalJs("window.onNativeRewardedAdEarned && window.onNativeRewardedAdEarned();")
    }

    private fun emitNativeAdClosed(earned: Boolean) {
        val flag = if (earned) "true" else "false"
        evalJs("window.onNativeRewardedAdClosed && window.onNativeRewardedAdClosed($flag);")
    }

    private fun emitNativeAdError(message: String) {
        val safeMsg = JSONObject.quote(message)
        evalJs("window.onNativeRewardedAdError && window.onNativeRewardedAdError($safeMsg);")
    }

    private fun clearPendingShow() {
        pendingShowUid = null
        pendingShowCustomData = null
    }

    private fun resetSessionState() {
        mainHandler.removeCallbacks(adLoadTimeoutRunnable)
        earnedInCurrentSession = false
        activeSessionUid = ""
        activeSessionId = ""
        clearPendingShow()
    }

    private fun loadRewardedAd(uid: String = "", customData: String = "") {
        if (uid.isNotBlank()) activeSessionUid = uid.trim()
        if (customData.isNotBlank()) activeSessionId = customData.trim()

        if (!isMobileAdsInitialized) {
            pendingLoadAfterInit = true
            emitNativeAdStatus("loading")
            initializeMobileAdsSdk()
            return
        }

        if (rewardedAd != null) {
            mainHandler.removeCallbacks(adLoadTimeoutRunnable)
            applySsvOptions(rewardedAd!!, activeSessionUid, activeSessionId)
            notifyWeb("onRewardedAdLoaded", JSONObject().put("ready", true))
            val queuedUid = pendingShowUid
            val queuedCustom = pendingShowCustomData
            if (!queuedUid.isNullOrBlank() && !queuedCustom.isNullOrBlank()) {
                clearPendingShow()
                showRewardedAdInternal(queuedUid, queuedCustom)
            }
            return
        }

        if (isLoadingAd) {
            emitNativeAdStatus("loading")
            return
        }

        isLoadingAd = true
        emitNativeAdStatus("loading")
        mainHandler.removeCallbacks(adLoadTimeoutRunnable)
        mainHandler.postDelayed(adLoadTimeoutRunnable, AD_LOAD_TIMEOUT_MS)

        val adRequest = AdRequest.Builder().build()
        RewardedAd.load(
            this,
            REWARDED_TEST_AD_UNIT_ID,
            adRequest,
            object : RewardedAdLoadCallback() {
                override fun onAdLoaded(ad: RewardedAd) {
                    mainHandler.removeCallbacks(adLoadTimeoutRunnable)
                    isLoadingAd = false
                    rewardedAd = ad
                    applySsvOptions(ad, activeSessionUid, activeSessionId)
                    Log.d(TAG, "Test RewardedAd loaded successfully")
                    notifyWeb("onRewardedAdLoaded", JSONObject().put("ready", true))

                    val queuedUid = pendingShowUid
                    val queuedCustom = pendingShowCustomData
                    if (!queuedUid.isNullOrBlank() && !queuedCustom.isNullOrBlank()) {
                        clearPendingShow()
                        showRewardedAdInternal(queuedUid, queuedCustom)
                    }
                }

                override fun onAdFailedToLoad(adError: LoadAdError) {
                    mainHandler.removeCallbacks(adLoadTimeoutRunnable)
                    isLoadingAd = false
                    rewardedAd = null
                    val hadPendingShow = !pendingShowUid.isNullOrBlank() || !pendingShowCustomData.isNullOrBlank()
                    resetSessionState()

                    val detailMsg = "Ad Not Available (Load Code ${adError.code}: ${adError.message})"
                    Log.w(TAG, "Rewarded ad failed to load: code=${adError.code}, msg=${adError.message}, domain=${adError.domain}")
                    emitNativeAdError(detailMsg)
                    notifyWeb(
                        "onRewardedAdFailed",
                        JSONObject()
                            .put("reason", "load_failed")
                            .put("code", adError.code)
                            .put("domain", adError.domain ?: "")
                            .put("message", detailMsg)
                    )
                    if (!hadPendingShow) {
                        emitNativeAdStatus("idle")
                    }
                }
            }
        )
    }

    private fun applySsvOptions(ad: RewardedAd, uid: String, customData: String) {
        if (uid.isBlank() && customData.isBlank()) return
        val optionsBuilder = ServerSideVerificationOptions.Builder()
        if (uid.isNotBlank()) {
            optionsBuilder.setUserId(uid)
        }
        if (customData.isNotBlank()) {
            optionsBuilder.setCustomData(customData)
        }
        ad.setServerSideVerificationOptions(optionsBuilder.build())
    }

    private fun showRewardedAdInternal(uid: String, customData: String) {
        runOnUiThread {
            if (!isWebViewOnTrustedDomain()) {
                Log.w(TAG, "Blocked showRewardedAd from untrusted origin: ${webView.url}")
                resetSessionState()
                emitNativeAdError("Ad Not Available (Untrusted Origin)")
                return@runOnUiThread
            }

            val cleanUid = uid.trim()
            val cleanCustomData = customData.trim()
            if (cleanUid.isEmpty() || cleanCustomData.isEmpty()) {
                resetSessionState()
                emitNativeAdError("Ad Not Available (Missing Session Data)")
                return@runOnUiThread
            }

            earnedInCurrentSession = false
            activeSessionUid = cleanUid
            activeSessionId = cleanCustomData

            if (!isMobileAdsInitialized) {
                pendingShowUid = cleanUid
                pendingShowCustomData = cleanCustomData
                pendingLoadAfterInit = true
                emitNativeAdStatus("loading")
                initializeMobileAdsSdk()
                return@runOnUiThread
            }

            val currentAd = rewardedAd
            if (currentAd == null) {
                pendingShowUid = cleanUid
                pendingShowCustomData = cleanCustomData
                emitNativeAdStatus("loading")
                loadRewardedAd(cleanUid, cleanCustomData)
                return@runOnUiThread
            }

            clearPendingShow()
            applySsvOptions(currentAd, cleanUid, cleanCustomData)

            currentAd.fullScreenContentCallback = object : FullScreenContentCallback() {
                override fun onAdShowedFullScreenContent() {
                    mainHandler.removeCallbacks(adLoadTimeoutRunnable)
                    emitNativeAdStatus("showing")
                }

                override fun onAdDismissedFullScreenContent() {
                    rewardedAd = null
                    val wasEarned = earnedInCurrentSession
                    resetSessionState()
                    emitNativeAdClosed(wasEarned)
                    notifyWeb("onRewardedAdClosed", JSONObject().put("closed", wasEarned))
                    if (isMobileAdsInitialized) {
                        loadRewardedAd()
                    } else {
                        pendingLoadAfterInit = true
                    }
                }

                override fun onAdFailedToShowFullScreenContent(adError: AdError) {
                    rewardedAd = null
                    resetSessionState()
                    val showMsg = "Ad Not Available (Show Code ${adError.code}: ${adError.message})"
                    Log.w(TAG, "Rewarded ad failed to show: code=${adError.code}, msg=${adError.message}")
                    emitNativeAdError(showMsg)
                    notifyWeb(
                        "onRewardedAdFailed",
                        JSONObject()
                            .put("reason", "show_failed")
                            .put("code", adError.code)
                            .put("message", showMsg)
                    )
                    if (isMobileAdsInitialized) {
                        loadRewardedAd()
                    } else {
                        pendingLoadAfterInit = true
                    }
                }
            }

            currentAd.show(this) { rewardItem ->
                emitNativeAdEarned()
                val payload = JSONObject()
                    .put("uid", cleanUid)
                    .put("sessionId", cleanCustomData)
                    .put("type", rewardItem.type)
                    .put("amount", rewardItem.amount)
                notifyWeb("onAdRewardEarned", payload)
            }
        }
    }

    private fun notifyWeb(eventName: String, payload: JSONObject) {
        runOnUiThread {
            if (!::webView.isInitialized || !isWebViewOnTrustedDomain()) return@runOnUiThread
            val safeJson = JSONObject.quote(payload.toString())
            val jsCode = """
                (function() {
                    try {
                        var data = JSON.parse($safeJson);
                        if (typeof window.$eventName === "function") {
                            window.$eventName(data);
                        }
                        window.dispatchEvent(new CustomEvent("$eventName", { detail: data }));
                    } catch (e) {}
                })();
            """.trimIndent()
            webView.evaluateJavascript(jsCode, null)
        }
    }

    inner class LudoAdBridge {
        @JavascriptInterface
        fun isRewardedAdReady(): Boolean {
            if (!isMobileAdsInitialized || !isWebViewOnTrustedDomain()) return false
            return rewardedAd != null
        }

        @JavascriptInterface
        fun preloadRewardedAd(uid: String = "", customData: String = "") {
            if (!isWebViewOnTrustedDomain()) return
            runOnUiThread {
                if (isMobileAdsInitialized) {
                    loadRewardedAd(uid, customData)
                } else {
                    if (uid.isNotBlank()) activeSessionUid = uid.trim()
                    if (customData.isNotBlank()) activeSessionId = customData.trim()
                    pendingLoadAfterInit = true
                    initializeMobileAdsSdk()
                }
            }
        }

        @JavascriptInterface
        fun showRewardedAd(uid: String = "", customData: String = "") {
            if (!isWebViewOnTrustedDomain()) {
                runOnUiThread {
                    resetSessionState()
                    emitNativeAdError("Ad Not Available (Untrusted Origin)")
                }
                return
            }
            showRewardedAdInternal(uid, customData)
        }
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (::webView.isInitialized && webView.canGoBack()) {
            webView.goBack()
        } else {
            @Suppress("DEPRECATION")
            super.onBackPressed()
        }
    }

    override fun onDestroy() {
        mainHandler.removeCallbacks(adLoadTimeoutRunnable)
        pendingPermissionRequest?.deny()
        pendingPermissionRequest = null
        resetSessionState()
        rewardedAd = null
        if (::webView.isInitialized) {
            webView.destroy()
        }
        super.onDestroy()
    }
}
