package com.jurassicfeed.app;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import androidx.core.content.FileProvider;
import androidx.core.content.pm.PackageInfoCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.plugin.WebView;
import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

@CapacitorPlugin(name = "AppUpdater")
public class AppUpdaterPlugin extends Plugin {

    private static final int CONNECT_TIMEOUT_MS = 15000;
    private static final int READ_TIMEOUT_MS = 60000;
    private static final int MAX_REDIRECTS = 6;
    private final ExecutorService executor = Executors.newSingleThreadExecutor();

    @PluginMethod
    public void getAppInfo(PluginCall call) {
        try {
            Context ctx = getContext();
            PackageManager pm = ctx.getPackageManager();
            PackageInfo pInfo = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                ? pm.getPackageInfo(ctx.getPackageName(), PackageManager.PackageInfoFlags.of(0))
                : pm.getPackageInfo(ctx.getPackageName(), 0);
            JSObject ret = new JSObject();
            ret.put("versionName", pInfo.versionName != null ? pInfo.versionName : "1.0");
            ret.put("versionCode", PackageInfoCompat.getLongVersionCode(pInfo));
            ret.put("packageName", ctx.getPackageName());
            ret.put("serverBasePath", getBridge().getServerBasePath());
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Impossible de lire les infos de l'application: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void downloadAndApplyOta(PluginCall call) {
        final String url = call.getString("url");
        if (url == null || !url.startsWith("https://")) {
            call.reject("URL HTTPS invalide pour la mise à jour web.");
            return;
        }
        final boolean reloadNow = call.getBoolean("reload", true);

        executor.execute(() -> {
            File zipFile = null;
            File stageDir = null;
            try {
                Context ctx = getContext();
                File filesDir = ctx.getFilesDir();
                zipFile = new File(ctx.getCacheDir(), "ota-bundle-" + System.currentTimeMillis() + ".zip");
                downloadFile(url, zipFile);

                stageDir = new File(filesDir, "ota_stage_" + System.currentTimeMillis());
                if (!stageDir.mkdirs()) {
                    throw new IOException("Impossible de créer le dossier temporaire OTA.");
                }

                unzipSafely(zipFile, stageDir);

                File indexFile = new File(stageDir, "index.html");
                if (!indexFile.exists() || indexFile.length() < 1024) {
                    throw new IOException("Bundle web invalide (index.html manquant ou incomplet).");
                }

                File targetDir = new File(filesDir, "ota_v" + System.currentTimeMillis());
                if (!stageDir.renameTo(targetDir)) {
                    throw new IOException("Impossible d'activer le dossier OTA.");
                }
                stageDir = null;

                String newPath = targetDir.getAbsolutePath();
                SharedPreferences prefs = ctx.getSharedPreferences(WebView.WEBVIEW_PREFS_NAME, Activity.MODE_PRIVATE);
                prefs.edit().putString(WebView.CAP_SERVER_PATH, newPath).apply();

                cleanupOldOtaDirs(filesDir, targetDir.getName());

                JSObject res = new JSObject();
                res.put("applied", true);
                res.put("path", newPath);

                if (reloadNow) {
                    Activity activity = getActivity();
                    if (activity != null) {
                        activity.runOnUiThread(() -> {
                            getBridge().setServerBasePath(newPath);
                            call.resolve(res);
                        });
                        return;
                    }
                }
                call.resolve(res);
            } catch (Exception e) {
                if (stageDir != null) {
                    deleteRecursively(stageDir);
                }
                call.reject("Échec de la mise à jour automatique: " + e.getMessage(), e);
            } finally {
                if (zipFile != null && zipFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    zipFile.delete();
                }
            }
        });
    }

    @PluginMethod
    public void downloadAndInstallApk(PluginCall call) {
        final String url = call.getString("url");
        if (url == null || !url.startsWith("https://")) {
            call.reject("URL HTTPS invalide pour l'APK.");
            return;
        }

        executor.execute(() -> {
            try {
                Context ctx = getContext();
                File updatesDir = new File(ctx.getCacheDir(), "updates");
                if (!updatesDir.exists() && !updatesDir.mkdirs()) {
                    throw new IOException("Impossible de créer le dossier de téléchargement.");
                }
                File apkFile = new File(updatesDir, "jurassic-feed-update.apk");
                if (apkFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    apkFile.delete();
                }

                downloadFile(url, apkFile);
                if (!apkFile.exists() || apkFile.length() < 100_000) {
                    throw new IOException("Fichier APK incomplet.");
                }

                Uri apkUri = FileProvider.getUriForFile(
                    ctx,
                    ctx.getPackageName() + ".fileprovider",
                    apkFile
                );

                Intent intent = new Intent(Intent.ACTION_VIEW);
                intent.setDataAndType(apkUri, "application/vnd.android.package-archive");
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);

                Activity activity = getActivity();
                if (activity != null) {
                    activity.runOnUiThread(() -> {
                        try {
                            activity.startActivity(intent);
                            JSObject res = new JSObject();
                            res.put("started", true);
                            call.resolve(res);
                        } catch (Exception ex) {
                            call.reject("Impossible de lancer l'installateur Android: " + ex.getMessage(), ex);
                        }
                    });
                } else {
                    ctx.startActivity(intent);
                    JSObject res = new JSObject();
                    res.put("started", true);
                    call.resolve(res);
                }
            } catch (Exception e) {
                call.reject("Échec du téléchargement de l'APK: " + e.getMessage(), e);
            }
        });
    }

    private void downloadFile(String initialUrl, File destination) throws IOException {
        String currentUrl = initialUrl;
        HttpURLConnection conn = null;
        try {
            for (int redirects = 0; redirects < MAX_REDIRECTS; redirects++) {
                URL url = new URL(currentUrl);
                conn = (HttpURLConnection) url.openConnection();
                conn.setInstanceFollowRedirects(false);
                conn.setConnectTimeout(CONNECT_TIMEOUT_MS);
                conn.setReadTimeout(READ_TIMEOUT_MS);
                conn.setRequestProperty("User-Agent", "JurassicFeed-Android-Updater");
                int code = conn.getResponseCode();
                if (code == HttpURLConnection.HTTP_MOVED_TEMP
                    || code == HttpURLConnection.HTTP_MOVED_PERM
                    || code == HttpURLConnection.HTTP_SEE_OTHER
                    || code == 307
                    || code == 308) {
                    String location = conn.getHeaderField("Location");
                    conn.disconnect();
                    if (location == null || !location.startsWith("https://")) {
                        throw new IOException("Redirection invalide.");
                    }
                    currentUrl = location;
                    continue;
                }
                if (code != HttpURLConnection.HTTP_OK) {
                    throw new IOException("Erreur HTTP " + code);
                }
                try (InputStream in = new BufferedInputStream(conn.getInputStream());
                     FileOutputStream out = new FileOutputStream(destination)) {
                    byte[] buffer = new byte[16384];
                    int read;
                    while ((read = in.read(buffer)) != -1) {
                        out.write(buffer, 0, read);
                    }
                    out.flush();
                }
                return;
            }
            throw new IOException("Trop de redirections HTTP.");
        } finally {
            if (conn != null) {
                conn.disconnect();
            }
        }
    }

    private void unzipSafely(File zipFile, File targetDir) throws IOException {
        String canonicalDest = targetDir.getCanonicalPath() + File.separator;
        try (ZipInputStream zis = new ZipInputStream(new BufferedInputStream(new FileInputStream(zipFile)))) {
            ZipEntry entry;
            byte[] buffer = new byte[16384];
            while ((entry = zis.getNextEntry()) != null) {
                File outFile = new File(targetDir, entry.getName());
                String canonicalOut = outFile.getCanonicalPath();
                if (!canonicalOut.startsWith(canonicalDest)) {
                    throw new IOException("Entrée zip non sécurisée: " + entry.getName());
                }
                if (entry.isDirectory()) {
                    if (!outFile.exists() && !outFile.mkdirs()) {
                        throw new IOException("Impossible de créer le dossier: " + outFile.getName());
                    }
                } else {
                    File parent = outFile.getParentFile();
                    if (parent != null && !parent.exists() && !parent.mkdirs()) {
                        throw new IOException("Impossible de créer le dossier parent.");
                    }
                    try (FileOutputStream fos = new FileOutputStream(outFile)) {
                        int len;
                        while ((len = zis.read(buffer)) > 0) {
                            fos.write(buffer, 0, len);
                        }
                    }
                }
                zis.closeEntry();
            }
        }
    }

    private void cleanupOldOtaDirs(File filesDir, String keepName) {
        File[] children = filesDir.listFiles();
        if (children == null) return;
        for (File child : children) {
            if (child.isDirectory() && child.getName().startsWith("ota_") && !child.getName().equals(keepName)) {
                deleteRecursively(child);
            }
        }
    }

    private void deleteRecursively(File file) {
        if (file == null || !file.exists()) return;
        if (file.isDirectory()) {
            File[] children = file.listFiles();
            if (children != null) {
                for (File child : children) {
                    deleteRecursively(child);
                }
            }
        }
        //noinspection ResultOfMethodCallIgnored
        file.delete();
    }
}
