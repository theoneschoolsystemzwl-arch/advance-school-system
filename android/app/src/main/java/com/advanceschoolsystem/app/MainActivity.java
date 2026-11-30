package com.advanceschoolsystem.app;

import android.app.Activity;
import android.os.Bundle;
import android.net.Uri;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.widget.TextView;
import android.view.Gravity;

public class MainActivity extends Activity {
    // Enable only after the independent Firebase Hosting site is verified.
    private static final boolean HOSTING_VERIFIED = false;
    private static final String HOST = "advance-school-system-zwl-2026.web.app";
    private WebView web;
    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        if (!HOSTING_VERIFIED) {
            TextView message = new TextView(this);
            message.setText("Advance School System\n\nIndependent hosting is not configured.");
            message.setGravity(Gravity.CENTER);
            message.setPadding(32, 32, 32, 32);
            setContentView(message);
            return;
        }
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.setWebViewClient(new WebViewClient() {
            private boolean blocked(Uri uri) {
                return !"https".equals(uri.getScheme()) || !HOST.equals(uri.getHost());
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return blocked(request.getUrl());
            }
        });
        setContentView(web);
        web.loadUrl("https://" + HOST + "/");
    }
    @Override public void onBackPressed() {
        if (web != null && web.canGoBack()) web.goBack(); else super.onBackPressed();
    }
}
