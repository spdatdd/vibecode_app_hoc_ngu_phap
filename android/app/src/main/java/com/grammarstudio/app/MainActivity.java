package com.grammarstudio.app;

import android.os.Build;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.Voice;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {

    private static final String GOOGLE_TTS_ENGINE = "com.google.android.tts";

    private TextToSpeech googleTts;
    private volatile boolean googleTtsReady = false;
    private String googleTtsVoicesJson = "[]";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        applyFullscreenImmersive();
        initGoogleTts(true);

        final boolean hasFirebase =
            getResources().getIdentifier("google_app_id", "string", getPackageName()) != 0;
        if (this.bridge != null && this.bridge.getWebView() != null) {
            this.bridge.getWebView().addJavascriptInterface(new Object() {
                @JavascriptInterface
                public boolean hasFirebase() {
                    return hasFirebase;
                }

                @JavascriptInterface
                public boolean isGoogleTtsReady() {
                    return googleTtsReady;
                }

                @JavascriptInterface
                public String getGoogleTtsVoices() {
                    return googleTtsVoicesJson;
                }

                @JavascriptInterface
                public void speakGoogleTts(String text, float rate, String voiceId) {
                    runOnUiThread(() -> speakWithGoogleTts(text, rate, voiceId));
                }

                @JavascriptInterface
                public void stopGoogleTts() {
                    runOnUiThread(() -> {
                        if (googleTts != null) {
                            googleTts.stop();
                        }
                    });
                }

                @JavascriptInterface
                public void exitApp() {
                    runOnUiThread(() -> finishAffinity());
                }
            }, "__AndroidBridge");
        }

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (bridge != null && bridge.getWebView() != null) {
                    bridge.getWebView().evaluateJavascript(
                        "window.__onNativeBack && window.__onNativeBack();",
                        null
                    );
                } else {
                    finishAffinity();
                }
            }
        });
    }

    private void initGoogleTts(boolean preferGoogleEngine) {
        TextToSpeech.OnInitListener listener = status -> {
            if (status == TextToSpeech.SUCCESS && googleTts != null) {
                googleTts.setLanguage(Locale.US);
                googleTtsReady = true;
                cacheGoogleVoices();
                notifyWebViewTtsReady();
            } else if (preferGoogleEngine) {
                // Fallback to system default TTS engine if Google Speech Services is unavailable
                if (googleTts != null) {
                    googleTts.shutdown();
                }
                initGoogleTts(false);
            }
        };

        if (preferGoogleEngine) {
            googleTts = new TextToSpeech(this, listener, GOOGLE_TTS_ENGINE);
        } else {
            googleTts = new TextToSpeech(this, listener);
        }
    }

    private void cacheGoogleVoices() {
        if (googleTts == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.LOLLIPOP) {
            googleTtsVoicesJson = "[]";
            return;
        }
        try {
            Set<Voice> voices = googleTts.getVoices();
            if (voices == null) {
                googleTtsVoicesJson = "[]";
                return;
            }
            List<Voice> englishVoices = new ArrayList<>();
            for (Voice v : voices) {
                if (v == null || v.getLocale() == null) continue;
                if ("en".equalsIgnoreCase(v.getLocale().getLanguage())) {
                    englishVoices.add(v);
                }
            }
            Collections.sort(englishVoices, Comparator.comparing(v -> v.getLocale().toLanguageTag() + ":" + v.getName()));

            JSONArray arr = new JSONArray();
            for (Voice v : englishVoices) {
                JSONObject obj = new JSONObject();
                String langTag = v.getLocale().toLanguageTag();
                String rawName = v.getName() != null ? v.getName() : langTag;
                String shortName = rawName.replace("-language", "").replace("#", " ");
                obj.put("id", rawName);
                obj.put("name", "Google " + shortName);
                obj.put("lang", langTag);
                obj.put("network", v.isNetworkConnectionRequired());
                arr.put(obj);
            }
            googleTtsVoicesJson = arr.toString();
        } catch (Exception e) {
            googleTtsVoicesJson = "[]";
        }
    }

    private void notifyWebViewTtsReady() {
        runOnUiThread(() -> {
            if (this.bridge != null && this.bridge.getWebView() != null) {
                this.bridge.getWebView().evaluateJavascript(
                    "window.__onGoogleTtsReady && window.__onGoogleTtsReady();",
                    null
                );
            }
        });
    }

    private void speakWithGoogleTts(String text, float rate, String voiceId) {
        if (!googleTtsReady || googleTts == null || text == null) return;
        float clampedRate = Math.max(0.5f, Math.min(2.0f, rate > 0 ? rate : 0.95f));
        googleTts.setSpeechRate(clampedRate);

        boolean matchedVoice = false;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP && voiceId != null && !voiceId.isEmpty()) {
            try {
                Set<Voice> voices = googleTts.getVoices();
                if (voices != null) {
                    for (Voice v : voices) {
                        if (v != null && voiceId.equals(v.getName())) {
                            googleTts.setVoice(v);
                            matchedVoice = true;
                            break;
                        }
                    }
                }
            } catch (Exception ignored) {}
        }
        if (!matchedVoice) {
            googleTts.setLanguage(Locale.US);
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            googleTts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "gs_utterance");
        } else {
            googleTts.speak(text, TextToSpeech.QUEUE_FLUSH, null);
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        applyFullscreenImmersive();
        if (this.bridge != null && this.bridge.getWebView() != null) {
            WebView wv = this.bridge.getWebView();
            wv.onResume();
            wv.resumeTimers();
            wv.evaluateJavascript("window.__onNativeLifecycle && window.__onNativeLifecycle(false);", null);
        }
    }

    @Override
    public void onPause() {
        if (googleTts != null) {
            googleTts.stop();
        }
        if (this.bridge != null && this.bridge.getWebView() != null) {
            WebView wv = this.bridge.getWebView();
            wv.evaluateJavascript("window.__onNativeLifecycle && window.__onNativeLifecycle(true);", null);
            wv.onPause();
            wv.pauseTimers();
        }
        super.onPause();
    }

    @Override
    public void onDestroy() {
        if (googleTts != null) {
            googleTts.stop();
            googleTts.shutdown();
            googleTts = null;
            googleTtsReady = false;
        }
        super.onDestroy();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            applyFullscreenImmersive();
        }
    }

    private void applyFullscreenImmersive() {
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode =
                WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(lp);
        }

        View decorView = getWindow().getDecorView();
        WindowInsetsControllerCompat controller =
            WindowCompat.getInsetsController(getWindow(), decorView);
        if (controller != null) {
            controller.setSystemBarsBehavior(
                WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            );
            controller.hide(WindowInsetsCompat.Type.systemBars());
        }

        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) {
            decorView.setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_FULLSCREEN
            );
        }
    }
}
