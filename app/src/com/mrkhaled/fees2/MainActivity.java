package com.mrkhaled.fees2;

import android.app.Activity;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.hardware.biometrics.BiometricPrompt;
import android.hardware.fingerprint.FingerprintManager;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.Toast;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;

public class MainActivity extends Activity {
    private static final String HOST = "https://appassets.androidplatform.net/index.html";
    private static final String LOCK_FILE = "fees-lock.json";
    private static final String MIRROR = "fees-data.json";
    private static final int RC_EXPORT = 41;
    private static final int RC_IMPORT = 42;
    private boolean fellBack = false;
    private String pendingExport = null;
    private WebView printer;
    private WebView web;
    private View splashLayer;

    @Override
    protected void onCreate(Bundle bundle) {
        super.onCreate(bundle);
        final FrameLayout root = new FrameLayout(this);
        WebView webView = new WebView(this);
        this.web = webView;
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(false);
        this.web.addJavascriptInterface(new Bridge(), "AndroidData");
        this.web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                String url = request.getUrl() == null ? "" : request.getUrl().toString();
                if (url.startsWith("https://appassets.androidplatform.net/")) {
                    try {
                        return new WebResourceResponse("text/html", "utf-8", getAssets().open("index.html"));
                    } catch (IOException e) {
                        return new WebResourceResponse("text/plain", "utf-8", new ByteArrayInputStream("index.html missing".getBytes()));
                    }
                }
                return null;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                hideSplash();
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (!fellBack) {
                    fellBack = true;
                    view.loadUrl("file:///android_asset/index.html");
                }
            }
        });
        root.addView(webView, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));

        FrameLayout cover = new FrameLayout(this);
        cover.setBackgroundResource(R.drawable.splash_bg);
        ImageView mark = new ImageView(this);
        mark.setImageResource(R.drawable.splash_icon);
        FrameLayout.LayoutParams markParams = new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.WRAP_CONTENT, FrameLayout.LayoutParams.WRAP_CONTENT);
        markParams.gravity = Gravity.CENTER;
        cover.addView(mark, markParams);
        this.splashLayer = cover;
        root.addView(cover, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));

        setContentView(root);
        this.web.loadUrl(HOST);
        root.postDelayed(new Runnable() {
            @Override
            public void run() {
                hideSplash();
            }
        }, 4000);
    }

    private void hideSplash() {
        final View layer = this.splashLayer;
        if (layer == null) return;
        this.splashLayer = null;
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                layer.animate().alpha(0f).setDuration(140).withEndAction(new Runnable() {
                    @Override
                    public void run() {
                        ViewGroup parent = (ViewGroup) layer.getParent();
                        if (parent != null) parent.removeView(layer);
                    }
                });
            }
        });
    }

    private class Bridge {
        @JavascriptInterface
        public void save(String json) {
            if (json == null) return;
            writeFile(MIRROR, json);
        }

        @JavascriptInterface
        public String load() {
            return readFile(MIRROR);
        }

        @JavascriptInterface
        public void saveLock(String json) {
            if (json == null) return;
            writeFile(LOCK_FILE, json);
        }

        @JavascriptInterface
        public String loadLock() {
            return readFile(LOCK_FILE);
        }

        @JavascriptInterface
        public void exportFile(String name, String text) {
            pendingExport = text == null ? "" : text;
            if (name == null || name.length() == 0) name = "student-fees-backup.json";
            Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
            intent.addCategory(Intent.CATEGORY_OPENABLE);
            intent.setType("application/json");
            intent.putExtra(Intent.EXTRA_TITLE, name);
            try {
                startActivityForResult(intent, RC_EXPORT);
            } catch (Exception e) {
                toast("مش قادر يفتح مكان الحفظ");
            }
        }

        @JavascriptInterface
        public void importFile() {
            Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
            intent.addCategory(Intent.CATEGORY_OPENABLE);
            intent.setType("*/*");
            try {
                startActivityForResult(intent, RC_IMPORT);
            } catch (Exception e) {
                toast("مش قادر يفتح ملفات الموبايل");
            }
        }

        @JavascriptInterface
        public void printHtml(final String html, final String jobName) {
            if (html == null || html.length() == 0) return;
            final String name = (jobName == null || jobName.length() == 0) ? "statement" : jobName;
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    printStatement(html, name);
                }
            });
        }

        @JavascriptInterface
        public void toast(String message) {
            showToast(message);
        }

        @JavascriptInterface
        public boolean biometricAvailable() {
            try {
                PackageManager pm = getPackageManager();
                boolean reader = pm.hasSystemFeature(PackageManager.FEATURE_FINGERPRINT)
                        || pm.hasSystemFeature("android.hardware.biometrics.face");
                if (!reader) return false;
                if (Build.VERSION.SDK_INT >= 23) {
                    FingerprintManager fm = (FingerprintManager) getSystemService(FINGERPRINT_SERVICE);
                    if (fm != null && fm.isHardwareDetected() && !fm.hasEnrolledFingerprints()) return false;
                }
                return true;
            } catch (Exception error) {
                return false;
            }
        }

        @JavascriptInterface
        public void requestBiometric() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    askFingerprint();
                }
            });
        }
    }

    private void askFingerprint() {
        try {
            if (Build.VERSION.SDK_INT >= 28) {
                new BiometricPrompt.Builder(this)
                        .setTitle("فتح مصاريف الدروس")
                        .setSubtitle("استخدم بصمة الإصبع")
                        .setNegativeButton("الرقم السري", getMainExecutor(), new DialogInterface.OnClickListener() {
                            @Override
                            public void onClick(DialogInterface dialog, int which) {
                                bioResult(false);
                            }
                        })
                        .build()
                        .authenticate(new CancellationSignal(), getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
                            @Override
                            public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
                                bioResult(true);
                            }

                            @Override
                            public void onAuthenticationError(int code, CharSequence message) {
                                bioResult(false);
                            }
                        });
                return;
            }
            if (Build.VERSION.SDK_INT >= 23) {
                FingerprintManager fm = (FingerprintManager) getSystemService(FINGERPRINT_SERVICE);
                if (fm != null && fm.isHardwareDetected() && fm.hasEnrolledFingerprints()) {
                    fm.authenticate(null, new CancellationSignal(), 0, new FingerprintManager.AuthenticationCallback() {
                        @Override
                        public void onAuthenticationSucceeded(FingerprintManager.AuthenticationResult result) {
                            bioResult(true);
                        }

                        @Override
                        public void onAuthenticationError(int code, CharSequence message) {
                            bioResult(false);
                        }
                    }, null);
                    return;
                }
                bioResult(false);
                return;
            }
            bioResult(false);
        } catch (Exception error) {
            bioResult(false);
        }
    }

    private void printStatement(String html, String jobName) {
        try {
            printer = new WebView(this);
            printer.getSettings().setJavaScriptEnabled(false);
            printer.setWebViewClient(new WebViewClient() {
                @Override
                public void onPageFinished(WebView view, String url) {
                    try {
                        PrintManager manager = (PrintManager) getSystemService(PRINT_SERVICE);
                        if (manager == null) {
                            showToast("مش قادر يفتح الطباعة");
                            return;
                        }
                        String name = "بيان مصاريف الدروس";
                        manager.print(name, view.createPrintDocumentAdapter(name), new PrintAttributes.Builder()
                                .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                                .setMinMargins(PrintAttributes.Margins.NO_MARGINS)
                                .build());
                    } catch (Exception error) {
                        showToast("مش قادر يفتح الطباعة");
                    }
                }
            });
            printer.loadDataWithBaseURL(null, html, "text/html", "UTF-8", null);
        } catch (Exception error) {
            showToast("مش قادر يفتح الطباعة");
        }
    }

    private void bioResult(final boolean ok) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (web != null) {
                    web.evaluateJavascript("window.__bioResult && window.__bioResult(" + (ok ? "true" : "false") + ")", null);
                }
            }
        });
    }

    private void writeFile(String name, String text) {
        File file = new File(getFilesDir(), name);
        File tmp = new File(getFilesDir(), name + ".tmp");
        try {
            FileOutputStream out = new FileOutputStream(tmp);
            out.write(text.getBytes("UTF-8"));
            out.flush();
            out.getFD().sync();
            out.close();
            if (!tmp.renameTo(file)) {
                FileOutputStream direct = new FileOutputStream(file);
                direct.write(text.getBytes("UTF-8"));
                direct.flush();
                direct.getFD().sync();
                direct.close();
                tmp.delete();
            }
        } catch (IOException e) {
        }
    }

    private String readFile(String name) {
        File file = new File(getFilesDir(), name);
        if (!file.exists()) return "";
        try {
            FileInputStream in = new FileInputStream(file);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buffer = new byte[8192];
            while (true) {
                int read = in.read(buffer);
                if (read == -1) {
                    in.close();
                    return out.toString("UTF-8");
                }
                out.write(buffer, 0, read);
            }
        } catch (IOException e) {
            return "";
        }
    }

    private void showToast(final String message) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                Toast.makeText(MainActivity.this, message, Toast.LENGTH_SHORT).show();
            }
        });
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == RC_EXPORT) {
            String text = pendingExport;
            pendingExport = null;
            if (resultCode != RESULT_OK || data == null || data.getData() == null) return;
            try {
                OutputStream out = getContentResolver().openOutputStream(data.getData(), "wt");
                if (out == null) throw new IOException("no stream");
                out.write((text == null ? "" : text).getBytes("UTF-8"));
                out.flush();
                out.close();
                showToast("تم حفظ ملف النسخة الاحتياطية");
            } catch (Exception e) {
                showToast("مش قادر يحفظ الملف");
            }
            return;
        }
        if (requestCode != RC_IMPORT || resultCode != RESULT_OK || data == null || data.getData() == null) return;
        try {
            InputStream in = getContentResolver().openInputStream(data.getData());
            if (in == null) throw new IOException("no stream");
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buffer = new byte[8192];
            while (true) {
                int read = in.read(buffer);
                if (read == -1) break;
                out.write(buffer, 0, read);
            }
            in.close();
            String text = out.toString("UTF-8");
            if (web != null) {
                web.evaluateJavascript("window.__importData && window.__importData(" + quote(text) + ")", null);
            }
        } catch (Exception e) {
            showToast("مش قادر يقرا الملف");
        }
    }

    private static String quote(String text) {
        StringBuilder sb = new StringBuilder("\"");
        for (int i = 0; i < text.length(); i++) {
            char c = text.charAt(i);
            switch (c) {
                case '\t': sb.append("\\t"); break;
                case '\n': sb.append("\\n"); break;
                case '\r': sb.append("\\r"); break;
                case '"': sb.append("\\\""); break;
                case '\\': sb.append("\\\\"); break;
                default:
                    if (c >= ' ' && c != 8232 && c != 8233) sb.append(c);
                    else sb.append(String.format("\\u%04x", Integer.valueOf(c)));
                    break;
            }
        }
        return sb.append('"').toString();
    }

    @Override
    public void onBackPressed() {
        if (web != null && web.canGoBack()) {
            web.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (web != null) web.evaluateJavascript("window.__flush && window.__flush()", null);
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }
}
