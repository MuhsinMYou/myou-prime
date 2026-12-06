package com.myou.prime.listener

import android.content.Context
import android.content.SharedPreferences
import org.json.JSONArray
import org.json.JSONObject

data class CachedAccount(
    val id: String,
    val name: String,
    val balance: Double
)

data class PendingTx(
    val date: String,
    val month: String,
    val description: String,
    val amount: Double,
    val type: String,
    val category: String,
    val bankHint: String,
    val hash: String,
    val timestampMs: Long
)

object Prefs {
    private const val PREF_NAME = "myou_prime_listener_prefs"
    private const val KEY_ENABLED = "listener_enabled"
    private const val KEY_ID_TOKEN = "fb_id_token"
    private const val KEY_REFRESH_TOKEN = "fb_refresh_token"
    private const val KEY_UID = "fb_uid"
    private const val KEY_EMAIL = "fb_email"
    private const val KEY_ACCOUNTS = "cached_accounts"
    private const val KEY_PENDING = "pending_txs"
    private const val KEY_RECENT_LOGS = "recent_logs"
    private const val KEY_DEDUP_MAP = "dedup_map"
    private const val KEY_DEDUP_DOCS = "dedup_docs"
    private const val KEY_UPDATE_URL = "update_base_url"
    private const val DEFAULT_UPDATE_URL = "https://myou-prime.vercel.app"

    fun getUpdateBaseUrl(ctx: Context): String =
        prefs(ctx).getString(KEY_UPDATE_URL, DEFAULT_UPDATE_URL) ?: DEFAULT_UPDATE_URL

    fun setUpdateBaseUrl(ctx: Context, url: String) {
        prefs(ctx).edit().putString(KEY_UPDATE_URL, url.trim()).apply()
    }

    private fun prefs(ctx: Context): SharedPreferences =
        ctx.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE)

    fun isEnabled(ctx: Context): Boolean = prefs(ctx).getBoolean(KEY_ENABLED, true)

    fun setEnabled(ctx: Context, enabled: Boolean) {
        prefs(ctx).edit().putBoolean(KEY_ENABLED, enabled).apply()
    }

    fun saveAuth(ctx: Context, uid: String, email: String, idToken: String, refreshToken: String) {
        prefs(ctx).edit()
            .putString(KEY_UID, uid)
            .putString(KEY_EMAIL, email)
            .putString(KEY_ID_TOKEN, idToken)
            .putString(KEY_REFRESH_TOKEN, refreshToken)
            .apply()
    }

    fun clearAuth(ctx: Context) {
        prefs(ctx).edit()
            .remove(KEY_UID)
            .remove(KEY_EMAIL)
            .remove(KEY_ID_TOKEN)
            .remove(KEY_REFRESH_TOKEN)
            .remove(KEY_ACCOUNTS)
            .apply()
    }

    fun isSignedIn(ctx: Context): Boolean =
        !getUid(ctx).isNullOrEmpty() && !getRefreshToken(ctx).isNullOrEmpty()

    fun getUid(ctx: Context): String? = prefs(ctx).getString(KEY_UID, null)
    fun getEmail(ctx: Context): String? = prefs(ctx).getString(KEY_EMAIL, null)
    fun getIdToken(ctx: Context): String? = prefs(ctx).getString(KEY_ID_TOKEN, null)
    fun getRefreshToken(ctx: Context): String? = prefs(ctx).getString(KEY_REFRESH_TOKEN, null)

    fun saveAccounts(ctx: Context, accounts: List<CachedAccount>) {
        val arr = JSONArray()
        for (a in accounts) {
            arr.put(JSONObject().apply {
                put("id", a.id)
                put("name", a.name)
                put("balance", a.balance)
            })
        }
        prefs(ctx).edit().putString(KEY_ACCOUNTS, arr.toString()).apply()
    }

    fun getAccounts(ctx: Context): List<CachedAccount> {
        val raw = prefs(ctx).getString(KEY_ACCOUNTS, null) ?: return emptyList()
        return try {
            val arr = JSONArray(raw)
            (0 until arr.length()).map { i ->
                val o = arr.getJSONObject(i)
                CachedAccount(
                    id = o.getString("id"),
                    name = o.getString("name"),
                    balance = o.optDouble("balance", 0.0)
                )
            }
        } catch (_: Exception) {
            emptyList()
        }
    }

    /**
     * Returns true if the same fingerprint was seen in the last 90 seconds.
     */
    @Synchronized
    fun isDuplicateAndRecord(ctx: Context, fingerprint: String, nowMs: Long): Boolean {
        val raw = prefs(ctx).getString(KEY_DEDUP_MAP, "{}") ?: "{}"
        val obj = try { JSONObject(raw) } catch (_: Exception) { JSONObject() }
        val cleaned = JSONObject()
        val windowMs = 120_000L

        var isDup = false
        val keys = obj.keys()
        while (keys.hasNext()) {
            val k = keys.next()
            val ts = obj.optLong(k, 0L)
            if (nowMs - ts < windowMs) {
                cleaned.put(k, ts)
                if (k == fingerprint) {
                    isDup = true
                }
            }
        }
        if (!isDup) {
            cleaned.put(fingerprint, nowMs)
        }
        prefs(ctx).edit().putString(KEY_DEDUP_MAP, cleaned.toString()).apply()
        return isDup
    }

    @Synchronized
    fun saveDedupDocId(ctx: Context, fingerprint: String, docId: String, nowMs: Long) {
        val raw = prefs(ctx).getString(KEY_DEDUP_DOCS, "{}") ?: "{}"
        val obj = try { JSONObject(raw) } catch (_: Exception) { JSONObject() }
        val cleaned = JSONObject()
        val keys = obj.keys()
        while (keys.hasNext()) {
            val k = keys.next()
            val entry = obj.optJSONObject(k) ?: continue
            if (nowMs - entry.optLong("ts", 0L) < 120_000L) {
                cleaned.put(k, entry)
            }
        }
        cleaned.put(fingerprint, JSONObject().apply {
            put("docId", docId)
            put("ts", nowMs)
        })
        prefs(ctx).edit().putString(KEY_DEDUP_DOCS, cleaned.toString()).apply()
    }

    @Synchronized
    fun getDedupDocId(ctx: Context, fingerprint: String, nowMs: Long): String? {
        val raw = prefs(ctx).getString(KEY_DEDUP_DOCS, "{}") ?: "{}"
        val obj = try { JSONObject(raw) } catch (_: Exception) { JSONObject() }
        val entry = obj.optJSONObject(fingerprint) ?: return null
        return if (nowMs - entry.optLong("ts", 0L) < 120_000L) {
            entry.optString("docId", "").ifBlank { null }
        } else {
            null
        }
    }

    @Synchronized
    fun enqueuePending(ctx: Context, tx: PendingTx) {
        val list = getPending(ctx).toMutableList()
        list.add(tx)
        savePending(ctx, list)
    }

    @Synchronized
    fun getPending(ctx: Context): List<PendingTx> {
        val raw = prefs(ctx).getString(KEY_PENDING, null) ?: return emptyList()
        return try {
            val arr = JSONArray(raw)
            (0 until arr.length()).map { i ->
                val o = arr.getJSONObject(i)
                PendingTx(
                    date = o.getString("date"),
                    month = o.getString("month"),
                    description = o.getString("description"),
                    amount = o.getDouble("amount"),
                    type = o.getString("type"),
                    category = o.getString("category"),
                    bankHint = o.optString("bankHint", ""),
                    hash = o.getString("hash"),
                    timestampMs = o.optLong("timestampMs", System.currentTimeMillis())
                )
            }
        } catch (_: Exception) {
            emptyList()
        }
    }

    @Synchronized
    fun savePending(ctx: Context, list: List<PendingTx>) {
        val arr = JSONArray()
        for (tx in list) {
            arr.put(JSONObject().apply {
                put("date", tx.date)
                put("month", tx.month)
                put("description", tx.description)
                put("amount", tx.amount)
                put("type", tx.type)
                put("category", tx.category)
                put("bankHint", tx.bankHint)
                put("hash", tx.hash)
                put("timestampMs", tx.timestampMs)
            })
        }
        prefs(ctx).edit().putString(KEY_PENDING, arr.toString()).apply()
    }

    @Synchronized
    fun addRecentLog(ctx: Context, entry: String) {
        val current = getRecentLogs(ctx).toMutableList()
        current.add(0, entry)
        val trimmed = current.take(5)
        val arr = JSONArray()
        trimmed.forEach { arr.put(it) }
        prefs(ctx).edit().putString(KEY_RECENT_LOGS, arr.toString()).apply()
    }

    fun getRecentLogs(ctx: Context): List<String> {
        val raw = prefs(ctx).getString(KEY_RECENT_LOGS, null) ?: return emptyList()
        return try {
            val arr = JSONArray(raw)
            (0 until arr.length()).map { arr.getString(it) }
        } catch (_: Exception) {
            emptyList()
        }
    }
}
