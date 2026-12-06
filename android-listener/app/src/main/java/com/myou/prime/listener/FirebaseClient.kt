package com.myou.prime.listener

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

object FirebaseClient {

    data class AuthResult(val ok: Boolean, val message: String)

    fun signIn(ctx: Context, email: String, password: String): AuthResult {
        return try {
            val url = URL("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${FirebaseConfig.API_KEY}")
            val body = JSONObject().apply {
                put("email", email.trim())
                put("password", password)
                put("returnSecureToken", true)
            }
            val (code, resp) = postJson(url, body.toString(), null)
            val json = JSONObject(resp)
            if (code in 200..299) {
                val uid = json.getString("localId")
                val idToken = json.getString("idToken")
                val refreshToken = json.getString("refreshToken")
                Prefs.saveAuth(ctx, uid, email.trim(), idToken, refreshToken)
                fetchAccounts(ctx)
                AuthResult(true, "Signed in as ${email.trim()}")
            } else {
                val errMsg = json.optJSONObject("error")?.optString("message") ?: "Sign in failed ($code)"
                AuthResult(false, errMsg)
            }
        } catch (e: Exception) {
            AuthResult(false, e.message ?: "Network error")
        }
    }

    fun refreshIdToken(ctx: Context): String? {
        val refreshToken = Prefs.getRefreshToken(ctx) ?: return null
        return try {
            val url = URL("https://securetoken.googleapis.com/v1/token?key=${FirebaseConfig.API_KEY}")
            val body = "grant_type=refresh_token&refresh_token=$refreshToken"
            val conn = (url.openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                setRequestProperty("Content-Type", "application/x-www-form-urlencoded")
                doOutput = true
                connectTimeout = 10_000
                readTimeout = 10_000
            }
            OutputStreamWriter(conn.outputStream).use { it.write(body) }
            val code = conn.responseCode
            val resp = readStream(if (code in 200..299) conn.inputStream else conn.errorStream)
            if (code in 200..299) {
                val json = JSONObject(resp)
                val newIdToken = json.getString("id_token")
                val newRefresh = json.optString("refresh_token", refreshToken)
                val uid = json.optString("user_id", Prefs.getUid(ctx) ?: "")
                val email = Prefs.getEmail(ctx) ?: ""
                Prefs.saveAuth(ctx, uid, email, newIdToken, newRefresh)
                newIdToken
            } else {
                null
            }
        } catch (_: Exception) {
            null
        }
    }

    fun fetchAccounts(ctx: Context): List<CachedAccount> {
        val uid = Prefs.getUid(ctx) ?: return emptyList()
        val token = refreshIdToken(ctx) ?: Prefs.getIdToken(ctx) ?: return emptyList()

        return try {
            val url = URL("https://firestore.googleapis.com/v1/projects/${FirebaseConfig.PROJECT_ID}/databases/(default)/documents:runQuery")
            val queryBody = JSONObject().apply {
                put("structuredQuery", JSONObject().apply {
                    put("from", JSONArray().put(JSONObject().put("collectionId", "accounts")))
                    put("where", JSONObject().apply {
                        put("fieldFilter", JSONObject().apply {
                            put("field", JSONObject().put("fieldPath", "userId"))
                            put("op", "EQUAL")
                            put("value", JSONObject().put("stringValue", uid))
                        })
                    })
                })
            }

            val (code, resp) = postJson(url, queryBody.toString(), token)
            if (code !in 200..299) return Prefs.getAccounts(ctx)

            val arr = JSONArray(resp)
            val result = mutableListOf<CachedAccount>()
            for (i in 0 until arr.length()) {
                val doc = arr.getJSONObject(i).optJSONObject("document") ?: continue
                val fullName = doc.getString("name")
                val docId = fullName.substringAfterLast("/")
                val fields = doc.getJSONObject("fields")
                val name = fields.optJSONObject("name")?.optString("stringValue") ?: continue
                val balObj = fields.optJSONObject("balance")
                val balance = balObj?.optDouble("doubleValue")
                    ?: balObj?.optString("integerValue")?.toDoubleOrNull()
                    ?: 0.0
                result.add(CachedAccount(id = docId, name = name, balance = balance))
            }
            Prefs.saveAccounts(ctx, result)
            result
        } catch (_: Exception) {
            Prefs.getAccounts(ctx)
        }
    }

    fun flushPending(ctx: Context): Int {
        val pending = Prefs.getPending(ctx)
        if (pending.isEmpty()) return 0

        val uid = Prefs.getUid(ctx) ?: return 0
        val token = refreshIdToken(ctx) ?: Prefs.getIdToken(ctx) ?: return 0
        val accounts = fetchAccounts(ctx)
        if (accounts.isEmpty()) return 0

        val remaining = mutableListOf<PendingTx>()
        var sentCount = 0

        for (tx in pending) {
            val matched = matchAccount(accounts, tx.bankHint) ?: accounts.first()
            val docId = writeTransactionAndUpdateBalance(uid, token, tx, matched)
            if (docId != null) {
                val fingerprint = "${String.format(Locale.US, "%.2f", tx.amount)}|${tx.type}"
                Prefs.saveDedupDocId(ctx, fingerprint, docId, tx.timestampMs)
                sentCount++
            } else {
                remaining.add(tx)
            }
        }
        Prefs.savePending(ctx, remaining)
        return sentCount
    }

    fun enrichTransactionDescription(ctx: Context, docId: String, newDescription: String): Boolean {
        val token = refreshIdToken(ctx) ?: Prefs.getIdToken(ctx) ?: return false
        return try {
            val patchUrl = URL("https://firestore.googleapis.com/v1/projects/${FirebaseConfig.PROJECT_ID}/databases/(default)/documents/transactions/$docId?updateMask.fieldPaths=description")
            val patchBody = JSONObject().put("fields", JSONObject().put("description", JSONObject().put("stringValue", newDescription)))
            val (code, _) = patchJson(patchUrl, patchBody.toString(), token)
            code in 200..299
        } catch (_: Exception) {
            false
        }
    }

    private fun matchAccount(accounts: List<CachedAccount>, bankHint: String): CachedAccount? {
        if (bankHint.isBlank()) return null
        val aliases = when (bankHint.uppercase(Locale.US)) {
            "KGB" -> listOf("kgb", "grameena", "gramin", "kerala")
            "SBI" -> listOf("sbi", "state bank")
            "KOTAK" -> listOf("kotak")
            "SLICE" -> listOf("slice")
            else -> listOf(bankHint.lowercase(Locale.US))
        }
        return accounts.firstOrNull { acc ->
            aliases.any { alias -> acc.name.contains(alias, ignoreCase = true) }
        }
    }

    private fun writeTransactionAndUpdateBalance(
        uid: String,
        idToken: String,
        tx: PendingTx,
        account: CachedAccount
    ): String? {
        return try {
            val isoNow = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US).apply {
                timeZone = TimeZone.getTimeZone("UTC")
            }.format(Date(tx.timestampMs))

            val createUrl = URL("https://firestore.googleapis.com/v1/projects/${FirebaseConfig.PROJECT_ID}/databases/(default)/documents/transactions")
            val fields = JSONObject().apply {
                put("date", JSONObject().put("stringValue", tx.date))
                put("month", JSONObject().put("stringValue", tx.month))
                put("description", JSONObject().put("stringValue", tx.description))
                put("amount", JSONObject().put("doubleValue", tx.amount))
                put("type", JSONObject().put("stringValue", tx.type))
                put("category", JSONObject().put("stringValue", tx.category))
                put("accountId", JSONObject().put("stringValue", account.id))
                put("account", JSONObject().put("stringValue", account.name))
                put("userId", JSONObject().put("stringValue", uid))
                put("source", JSONObject().put("stringValue", "android_listener"))
                put("rawNotificationHash", JSONObject().put("stringValue", tx.hash))
                put("createdAt", JSONObject().put("timestampValue", isoNow))
            }
            val docBody = JSONObject().put("fields", fields)
            val (code, resp) = postJson(createUrl, docBody.toString(), idToken)
            if (code !in 200..299) return null

            val createdDocId = JSONObject(resp).optString("name", "").substringAfterLast("/").ifBlank { null }

            val delta = if (tx.type == "credit") tx.amount else -tx.amount
            val newBalance = account.balance + delta
            val patchUrl = URL("https://firestore.googleapis.com/v1/projects/${FirebaseConfig.PROJECT_ID}/databases/(default)/documents/accounts/${account.id}?updateMask.fieldPaths=balance")
            val patchBody = JSONObject().put("fields", JSONObject().put("balance", JSONObject().put("doubleValue", newBalance)))
            patchJson(patchUrl, patchBody.toString(), idToken)
            createdDocId
        } catch (_: Exception) {
            null
        }
    }

    private fun postJson(url: URL, jsonBody: String, idToken: String?): Pair<Int, String> {
        val conn = (url.openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            setRequestProperty("Content-Type", "application/json")
            if (idToken != null) setRequestProperty("Authorization", "Bearer $idToken")
            doOutput = true
            connectTimeout = 10_000
            readTimeout = 10_000
        }
        OutputStreamWriter(conn.outputStream).use { it.write(jsonBody) }
        val code = conn.responseCode
        val resp = readStream(if (code in 200..299) conn.inputStream else conn.errorStream)
        return code to resp
    }

    private fun patchJson(url: URL, jsonBody: String, idToken: String): Pair<Int, String> {
        val conn = (url.openConnection() as HttpURLConnection).apply {
            requestMethod = "PATCH"
            setRequestProperty("Content-Type", "application/json")
            setRequestProperty("Authorization", "Bearer $idToken")
            doOutput = true
            connectTimeout = 10_000
            readTimeout = 10_000
        }
        OutputStreamWriter(conn.outputStream).use { it.write(jsonBody) }
        val code = conn.responseCode
        val resp = readStream(if (code in 200..299) conn.inputStream else conn.errorStream)
        return code to resp
    }

    private fun readStream(stream: java.io.InputStream?): String {
        if (stream == null) return ""
        return BufferedReader(InputStreamReader(stream)).use { it.readText() }
    }
}
