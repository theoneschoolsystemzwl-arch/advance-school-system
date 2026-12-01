package com.onecoreera.advanceschool.zafarwal;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.*;
import android.widget.*;
import android.graphics.Color;

public class MainActivity extends Activity {
    private static final String HOST="advance-school-system-zwl-2026.web.app";
    private static final String HOME="https://"+HOST+"/?view=app";
    private static final int PICK_FILE=101;
    private WebView web;
    private ValueCallback<Uri[]> picker;
    private ProgressBar progress;
    private boolean allowed(Uri uri) {
        return uri!=null && "https".equalsIgnoreCase(uri.getScheme()) &&
            HOST.equalsIgnoreCase(uri.getHost()) && (uri.getPort()==-1 || uri.getPort()==443);
    }
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(Color.rgb(0,76,65));
        getWindow().setNavigationBarColor(Color.rgb(0,76,65));
        LinearLayout root=new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        if(android.os.Build.VERSION.SDK_INT>=35) root.setOnApplyWindowInsetsListener((v,i)->{
            android.graphics.Insets bars=i.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout());
            v.setPadding(bars.left,bars.top,bars.right,bars.bottom);
            return i;
        });
        progress=new ProgressBar(this,null,android.R.attr.progressBarStyleHorizontal);
        progress.setMax(100);
        root.addView(progress,new LinearLayout.LayoutParams(-1,4));
        web=new WebView(this);
        root.addView(web,new LinearLayout.LayoutParams(-1,0,1));
        setContentView(root);
        WebSettings settings=web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setSupportMultipleWindows(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);
        WebView.setWebContentsDebuggingEnabled(false);
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest req){
                if(!req.isForMainFrame()) return false;
                Uri uri=req.getUrl();
                if(allowed(uri)) return false;
                if("https".equalsIgnoreCase(uri.getScheme())||"mailto".equalsIgnoreCase(uri.getScheme())||"tel".equalsIgnoreCase(uri.getScheme())){
                    try { startActivity(new Intent(Intent.ACTION_VIEW,uri)); } catch(Exception ignored) {}
                }
                return true;
            }
            @Override public void onReceivedError(WebView v,WebResourceRequest req,WebResourceError error){
                if(req.isForMainFrame()) new AlertDialog.Builder(MainActivity.this)
                    .setTitle("Connection unavailable").setMessage("Check your internet connection and try again. Existing cloud records are not deleted.")
                    .setPositiveButton("Retry",(d,w)->web.loadUrl(HOME)).setNegativeButton("Close",null).show();
            }
        });
        web.setWebChromeClient(new WebChromeClient(){
            @Override public void onProgressChanged(WebView v,int value){
                progress.setProgress(value);progress.setVisibility(value==100?View.GONE:View.VISIBLE);
            }
            @Override public boolean onShowFileChooser(WebView v,ValueCallback<Uri[]> cb,FileChooserParams params){
                if(picker!=null) picker.onReceiveValue(null);
                picker=cb;
                try { startActivityForResult(params.createIntent(),PICK_FILE);return true; }
                catch(Exception e){picker.onReceiveValue(null);picker=null;return false;}
            }
        });
        if(state==null || web.restoreState(state)==null) web.loadUrl(HOME);
    }
    @Override protected void onActivityResult(int request,int result,Intent data){
        super.onActivityResult(request,result,data);
        if(request==PICK_FILE && picker!=null){
            picker.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result,data));picker=null;
        }
    }
    @Override protected void onSaveInstanceState(Bundle state){web.saveState(state);super.onSaveInstanceState(state);}
    @Override public void onBackPressed(){
        if(web.canGoBack())web.goBack();else new AlertDialog.Builder(this).setTitle("Exit Advance School?").setMessage("Save your changes before leaving.").setPositiveButton("Exit",(d,w)->finish()).setNegativeButton("Cancel",null).show();
    }
}