package com.myou.prime.listener

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.Executors

class TransactionNotificationService : NotificationListenerService() {

    private val executor = Executors.newSingleThreadExecutor()

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        if (sbn == null) return
        if (!Prefs.isEnabled(this)) return
        if (!Prefs.isSignedIn(this)) return

        val packageName = sbn.packageName ?: return
        if (packageName !in NotificationParser.ALLOWED_PACKAGES) return

        val extras = sbn.notification?.extras ?: return
        val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString() ?: ""
        val text = (extras.getCharSequence(Notification.EXTRA_BIG_TEXT)
            ?: extras.getCharSequence(Notification.EXTRA_TEXT))?.toString() ?: ""

        val parsed = NotificationParser.parse(packageName, title, text) ?: return
        val nowMs = System.currentTimeMillis()
        val timeLabel = SimpleDateFormat("HH:mm", Locale.US).format(Date(nowMs))
        val sign = if (parsed.type == "credit") "+" else "-"
        val bankLabel = if (parsed.bankHint.isNotBlank()) " (${parsed.bankHint})" else ""

        if (Prefs.isDuplicateAndRecord(this, parsed.dedupFingerprint, nowMs)) {
            if (parsed.hasPersonName) {
                val existingDocId = Prefs.getDedupDocId(this, parsed.dedupFingerprint, nowMs)
                if (existingDocId != null) {
                    executor.execute {
                        if (FirebaseClient.enrichTransactionDescription(applicationContext, existingDocId, parsed.description)) {
                            Prefs.addRecentLog(
                                applicationContext,
                                "[$timeLabel] $sign₹${parsed.amount}$bankLabel · ${parsed.description} [Updated Name]"
                            )
                        }
                    }
                }
            }
            return
        }

        val pending = PendingTx(
            date = parsed.date,
            month = parsed.month,
            description = parsed.description,
            amount = parsed.amount,
            type = parsed.type,
            category = parsed.category,
            bankHint = parsed.bankHint,
            hash = parsed.hash,
            timestampMs = nowMs
        )

        Prefs.enqueuePending(this, pending)

        executor.execute {
            val sent = FirebaseClient.flushPending(applicationContext)
            val status = if (sent > 0) "Synced" else "Queued"
            Prefs.addRecentLog(
                applicationContext,
                "[$timeLabel] $sign₹${parsed.amount}$bankLabel · ${parsed.description} [$status]"
            )
        }
    }
}
