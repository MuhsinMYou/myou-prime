package com.myou.prime.listener

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import org.json.JSONObject
import java.io.BufferedReader
import java.io.File
import java.io.FileOutputStream
import java.io.InputStreamReader
import java.net.HttpURLConnection
import java.net.URL

data class AppUpdateInfo(
    val versionCode: Long,
    val versionName: String,
    val apkUrl: String,
    val notes: String
)

object AppUpdater {

    fun getCurrentVersionCode(ctx: Context): Long {
        return try {
            val pInfo = ctx.packageManager.getPackageInfo(ctx.packageName, 0)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                pInfo.longVersionCode
            } else {
                @Suppress("DEPRECATION")
                pInfo.versionCode.toLong()
            }
        } catch (_: Exception) {
            1L
        }
    }

    fun getCurrentVersionName(ctx: Context): String {
        return try {
            ctx.packageManager.getPackageInfo(ctx.packageName, 0).versionName ?: "1.0.0"
        } catch (_: Exception) {
            "1.0.0"
        }
    }

    fun checkForUpdate(ctx: Context, baseUrl: String): AppUpdateInfo? {
        val cleanBase = baseUrl.trim().trimEnd('/')
        if (cleanBase.isEmpty()) return null
        val manifestUrl = "$cleanBase/downloads/listener-version.json?t=${System.currentTimeMillis()}"
        return try {
            val conn = (URL(manifestUrl).openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 10_000
                readTimeout = 10_000
            }
            if (conn.responseCode !in 200..299) return null
            val body = BufferedReader(InputStreamReader(conn.inputStream)).use { it.readText() }
            val json = JSONObject(body)
            val remoteCode = json.optLong("versionCode", 0L)
            val remoteName = json.optString("versionName", "")
            val rawApkUrl = json.optString("apkUrl", "")
            val notes = json.optString("notes", "")
            val resolvedApkUrl = if (rawApkUrl.startsWith("http")) {
                rawApkUrl
            } else {
                "$cleanBase${if (rawApkUrl.startsWith("/")) "" else "/"}$rawApkUrl"
            }
            if (remoteCode > getCurrentVersionCode(ctx) && resolvedApkUrl.isNotBlank()) {
                AppUpdateInfo(remoteCode, remoteName, resolvedApkUrl, notes)
            } else {
                null
            }
        } catch (_: Exception) {
            null
        }
    }

    fun downloadAndInstall(ctx: Context, apkUrl: String): Pair<Boolean, String> {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !ctx.packageManager.canRequestPackageInstalls()) {
            val intent = Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:${ctx.packageName}")
            ).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            ctx.startActivity(intent)
            return false to "Allow 'Install unknown apps' for MYou Prime Listener, then tap Update again."
        }

        return try {
            val updatesDir = File(ctx.cacheDir, "updates").apply { mkdirs() }
            val apkFile = File(updatesDir, "MYou-Prime-Listener.apk")

            val conn = (URL(apkUrl).openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 15_000
                readTimeout = 30_000
            }
            if (conn.responseCode !in 200..299) {
                return false to "Download failed (HTTP ${conn.responseCode})"
            }

            conn.inputStream.use { input ->
                FileOutputStream(apkFile).use { output ->
                    input.copyTo(output)
                }
            }

            val apkUri = FileProvider.getUriForFile(
                ctx,
                "${ctx.packageName}.fileprovider",
                apkFile
            )
            val installIntent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(apkUri, "application/vnd.android.package-archive")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            ctx.startActivity(installIntent)
            true to "Installer launched"
        } catch (e: Exception) {
            false to (e.message ?: "Update failed")
        }
    }
}
