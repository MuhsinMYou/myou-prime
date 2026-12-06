package com.myou.prime.listener

import java.security.MessageDigest
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

data class ParsedTransaction(
    val amount: Double,
    val type: String, // "debit" or "credit"
    val description: String,
    val category: String,
    val bankHint: String,
    val date: String,
    val month: String,
    val dedupFingerprint: String,
    val hash: String
)

object NotificationParser {

    /**
     * Strict package allowlist: only approved UPI, Bank, and SMS apps are inspected.
     * Every other notification on the phone is ignored immediately.
     */
    val ALLOWED_PACKAGES = setOf(
        "com.google.android.apps.nbu.paisa.user", // Google Pay
        "com.phonepe.app",                        // PhonePe
        "net.one97.paytm",                        // Paytm
        "in.org.npci.upiapp",                     // BHIM
        "com.msf.kbank.mobile",                   // Kotak Mobile Banking
        "com.kotak.bank.mobileapp",               // Kotak811
        "com.sbi.lotusintouch",                   // YONO SBI
        "com.sbi.SBIFreedomPlus",                 // YONO Lite SBI
        "com.kgb.kgbmPay",                        // Kerala Gramin Bank
        "com.lcode.kgbmobilebanking",             // KGB Mobile Banking
        "indwin.c3.shareapp",                     // Slice
        "com.google.android.apps.messaging",      // Google Messages (Bank SMS)
        "com.samsung.android.messaging",          // Samsung Messages (Bank SMS)
        "com.android.mms"                         // Stock Android SMS
    )

    private val AMOUNT_REGEX = Regex("""(?:₹|Rs\.?|INR)\s*([0-9,]+(?:\.[0-9]{1,2})?)""", RegexOption.IGNORE_CASE)
    private val DEBIT_REGEX = Regex("""\b(debited|paid|sent|spent|withdrawn|purchase|transferred to|dr\b|deducted)\b""", RegexOption.IGNORE_CASE)
    private val CREDIT_REGEX = Regex("""\b(credited|received|deposited|refund|cashback|cr\b)\b""", RegexOption.IGNORE_CASE)
    private val OTP_REGEX = Regex("""\b(otp|one time password|verification code|do not share)\b""", RegexOption.IGNORE_CASE)

    fun parse(packageName: String, title: String, text: String): ParsedTransaction? {
        if (packageName !in ALLOWED_PACKAGES) return null

        val combined = "$title $text".trim()
        if (combined.isEmpty()) return null

        // Never parse OTP messages
        if (OTP_REGEX.containsMatchIn(combined) && !DEBIT_REGEX.containsMatchIn(combined) && !CREDIT_REGEX.containsMatchIn(combined)) {
            return null
        }

        val amountMatch = AMOUNT_REGEX.find(combined) ?: return null
        val amountStr = amountMatch.groupValues[1].replace(",", "")
        val amount = amountStr.toDoubleOrNull() ?: return null
        if (amount <= 0.0) return null

        val isDebit = DEBIT_REGEX.containsMatchIn(combined)
        val isCredit = CREDIT_REGEX.containsMatchIn(combined)
        if (!isDebit && !isCredit) return null

        val type = if (isCredit && !isDebit) "credit" else "debit"
        val bankHint = detectBankHint(combined)
        val description = extractDescription(title, text, type)
        val category = if (combined.contains("upi", ignoreCase = true)) "UPI Transfer" else "Other"

        val now = Date()
        val dateStr = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(now)
        val monthStr = SimpleDateFormat("yyyy-MM", Locale.US).format(now)

        val dedupFingerprint = "${String.format(Locale.US, "%.2f", amount)}|$type|${bankHint.lowercase(Locale.US)}"
        val hash = sha256("$packageName|$combined|${now.time / 60000}")

        return ParsedTransaction(
            amount = amount,
            type = type,
            description = description,
            category = category,
            bankHint = bankHint,
            date = dateStr,
            month = monthStr,
            dedupFingerprint = dedupFingerprint,
            hash = hash
        )
    }

    private fun detectBankHint(text: String): String {
        val lower = text.lowercase(Locale.US)
        return when {
            lower.contains("kgb") || lower.contains("kerala gramin") || lower.contains("gramin") -> "KGB"
            lower.contains("kotak") -> "Kotak"
            lower.contains("sbi") || lower.contains("state bank") -> "SBI"
            lower.contains("slice") -> "Slice"
            lower.contains("hdfc") -> "HDFC"
            lower.contains("icici") -> "ICICI"
            lower.contains("axis") -> "Axis"
            else -> ""
        }
    }

    private fun extractDescription(title: String, text: String, type: String): String {
        val merchantRegex = Regex("""(?:to|from|at|info[:\s]+)\s+([A-Za-z0-9 &._-]{2,40})""", RegexOption.IGNORE_CASE)
        val match = merchantRegex.find(text)
        if (match != null) {
            val candidate = match.groupValues[1].trim()
            if (candidate.length >= 2) return candidate
        }
        val cleanTitle = title.trim()
        if (cleanTitle.isNotEmpty() && cleanTitle.length <= 45) return cleanTitle
        return if (type == "credit") "Auto Credit" else "Auto Debit"
    }

    private fun sha256(input: String): String {
        val bytes = MessageDigest.getInstance("SHA-256").digest(input.toByteArray())
        return bytes.joinToString("") { "%02x".format(it) }.take(16)
    }
}
