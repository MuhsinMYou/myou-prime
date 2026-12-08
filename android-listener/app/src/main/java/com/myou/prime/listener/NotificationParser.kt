package com.myou.prime.listener

import java.security.MessageDigest
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

data class ParsedTransaction(
    val amount: Double,
    val type: String, // "debit" or "credit"
    val description: String,
    val hasPersonName: Boolean,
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
        "indwin.c3.shareapp",                     // Slice (legacy)
        "com.slicepay.app",                       // Slice
        "in.sliceit.android",                     // Slice
        "com.slice.android",                      // Slice SFB
        "com.slice.sfb",                          // Slice SFB
        "com.google.android.apps.messaging",      // Google Messages (Bank SMS)
        "com.samsung.android.messaging",          // Samsung Messages (Bank SMS)
        "com.android.mms",                        // Stock Android SMS
        "com.google.android.gm"                   // Gmail (Bank/Slice Email Alerts)
    )

    private val AMOUNT_REGEX = Regex("""(?:₹|Rs\.?|INR)\s*([0-9,]+(?:\.[0-9]{1,2})?)""", RegexOption.IGNORE_CASE)
    private val DEBIT_REGEX = Regex("""\b(debited|paid|sent|spent|withdrawn|transferred\s+to|dr\b|deducted)\b""", RegexOption.IGNORE_CASE)
    private val CREDIT_REGEX = Regex("""\b(credited|received|deposited|refunded|cr\b)\b""", RegexOption.IGNORE_CASE)
    private val OTP_REGEX = Regex("""\b(otp|one\s+time\s+password|verification\s+code|do\s+not\s+share)\b""", RegexOption.IGNORE_CASE)
    private val PROMO_REGEX = Regex(
        """\b(up\s*to|upto|offer|unlock|apply\s+now|apply\s+for|personal\s+loan|loan\s+of|emi|emis|welcome\s+reward|rewards|scratch\s+card|win|learn\s+more|know\s+more|claim|discount|limited\s+time|pre-approved|eligible|invite|refer\s+and\s+earn|low\s+emis|borrow\s+order|loan\s+agreement|sanction)\b""",
        RegexOption.IGNORE_CASE
    )
    private val TX_CONTEXT_REGEX = Regex(
        """(\ba/c\b|\bacct\b|\baccount\b|\bupi\b|\bref\b|\bvpa\b|\bbank\b|xx+\d{2,}|\bcard\b|^\s*(?:paid|sent|received)\s+(?:₹|rs\.?|inr)|(?:₹|rs\.?|inr)\s*[0-9,.]+\s+(?:paid|sent|received|debited|credited))""",
        RegexOption.IGNORE_CASE
    )

    fun isAllowedPackage(packageName: String): Boolean {
        if (packageName in ALLOWED_PACKAGES) return true
        val lower = packageName.lowercase(Locale.US)
        return lower.contains("slice") || lower.contains("kotak") || lower.contains("kgb") || lower.contains("gramin")
    }

    fun parse(packageName: String, title: String, text: String): ParsedTransaction? {
        if (!isAllowedPackage(packageName)) return null

        val combined = "$title $text".trim()
        if (combined.isEmpty()) return null

        // Never parse OTPs or promotional/loan/offer notifications
        if (OTP_REGEX.containsMatchIn(combined) || PROMO_REGEX.containsMatchIn(combined)) {
            return null
        }

        // For Gmail, only inspect emails that mention a tracked bank/UPI brand
        if (packageName == "com.google.android.gm" && detectBankHint(combined, packageName).isEmpty()) {
            return null
        }

        // Must look like an actual bank/UPI transaction alert
        if (!TX_CONTEXT_REGEX.containsMatchIn(combined)) {
            return null
        }

        val amountMatch = AMOUNT_REGEX.find(combined) ?: return null
        val amountStr = amountMatch.groupValues[1].replace(",", "")
        val amount = amountStr.toDoubleOrNull() ?: return null
        if (amount <= 0.0) return null

        val debitMatch = DEBIT_REGEX.find(combined)
        val creditMatch = CREDIT_REGEX.find(combined)
        if (debitMatch == null && creditMatch == null) return null

        val type = when {
            creditMatch != null && debitMatch == null -> "credit"
            debitMatch != null && creditMatch == null -> "debit"
            creditMatch != null && debitMatch != null ->
                if (creditMatch.range.first < debitMatch.range.first) "credit" else "debit"
            else -> "debit"
        }

        val bankHint = detectBankHint(combined, packageName)
        val (description, hasPersonName) = extractDescription(title, text, type)
        val category = if (combined.contains("upi", ignoreCase = true)) "UPI Transfer" else "Other"

        val now = Date()
        val dateStr = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(now)
        val monthStr = SimpleDateFormat("yyyy-MM", Locale.US).format(now)

        // Deduplicate by amount + type across UPI app & bank SMS within 120s
        val dedupFingerprint = "${String.format(Locale.US, "%.2f", amount)}|$type"
        val hash = sha256("$packageName|$combined|${now.time / 60000}")

        return ParsedTransaction(
            amount = amount,
            type = type,
            description = description,
            hasPersonName = hasPersonName,
            category = category,
            bankHint = bankHint,
            date = dateStr,
            month = monthStr,
            dedupFingerprint = dedupFingerprint,
            hash = hash
        )
    }

    private fun detectBankHint(text: String, packageName: String = ""): String {
        val lower = text.lowercase(Locale.US)
        val pkg = packageName.lowercase(Locale.US)
        return when {
            lower.contains("kgb") || lower.contains("kerala grameen") || lower.contains("kerala gramin") || lower.contains("grameena") || lower.contains("gramin") || pkg.contains("kgb") || pkg.contains("gramin") -> "KGB"
            lower.contains("kotak") || pkg.contains("kotak") || pkg.contains("kbank") -> "Kotak"
            lower.contains("sbi") || lower.contains("state bank") || pkg.contains("sbi") -> "SBI"
            lower.contains("slice") || pkg.contains("slice") -> "Slice"
            lower.contains("hdfc") || pkg.contains("hdfc") -> "HDFC"
            lower.contains("icici") || pkg.contains("icici") -> "ICICI"
            lower.contains("axis") || pkg.contains("axis") -> "Axis"
            else -> ""
        }
    }

    private fun extractDescription(title: String, text: String, type: String): Pair<String, Boolean> {
        val ignoreWords = setOf(
            "view", "more", "details", "know", "here", "click", "tap",
            "a/c", "ac", "account", "your a/c", "your account", "your bank",
            "bank", "kotak", "kotak bank", "sbi", "state bank", "hdfc", "hdfc bank",
            "icici", "icici bank", "axis", "axis bank", "kgb", "kerala grameena bank",
            "slice", "slice bank", "google pay", "gpay", "phonepe", "paytm", "bhim",
            "messages", "upi", "upi payment", "upi payment received", "payment",
            "money", "balance", "date", "inr", "rs"
        )

        // Strip sender bank account phrases & trailing ref/balance/date boilerplate across all Indian banks
        val cleanedText = text
            .replace(Regex("""(?i)\bfrom\s+(?:your\s+)?(?:kotak|sbi|state\s+bank|hdfc|icici|axis|kgb|kerala\s+grameen[a]?|slice)\s*(?:bank\s*)?(?:a/?c|acct|account)?\s*(?:no\.?)?\s*[xX*0-9]*"""), " ")
            .replace(Regex("""(?i)\b(?:in|to)\s+your\s+(?:kotak|sbi|hdfc|icici|axis|kgb|slice)?\s*(?:bank\s*)?(?:a/?c|acct|account)?\b.*"""), " ")
            .replace(Regex("""(?i)\b(tap|click)\s+to\s+view\.?"""), " ")
            .replace(Regex("""(?i)\b(?:upi\s*)?ref\.?\s*(?:no\.?)?\s*[:#]?\s*[0-9]+.*"""), " ")
            .replace(Regex("""(?i)\bavl\.?\s*bal\.?.*"""), " ")
            .replace(Regex("""(?i)\bbal(?:ance)?\s*[:.]?\s*(?:rs\.?|inr|₹).*"""), " ")
            .replace(Regex("""(?i)\bon\s+(?:date\s+)?\d{1,2}[/-]?(?:[a-z]{3}|\d{1,2})[/-]?\d{2,4}.*"""), " ")
            .trim()

        val merchantRegex = Regex(
            """(?:paid\s+to|sent\s+to|trf\s+to|transfer(?:red)?\s+to|received\s+from|credited\s+by|from|to|at|via|info[:\s]+)\s+([A-Za-z0-9 @&._-]{2,45})""",
            RegexOption.IGNORE_CASE
        )
        for (source in listOf(cleanedText, title)) {
            for (match in merchantRegex.findAll(source)) {
                var candidate = match.groupValues[1].trim().trimEnd('.', ',', ';', '-', '!')
                // Strip trailing "on ..." or "for ..." if captured
                candidate = candidate.replace(Regex("""(?i)\s+(?:on|for|via|using|with)\s+.*$"""), "").trim()
                val lower = candidate.lowercase(Locale.US)
                val looksLikeAccount = lower.startsWith("no.") || lower.startsWith("a/c") || lower.startsWith("acct") || lower.startsWith("xxxx") || lower.startsWith("xx") && candidate.drop(2).all { it.isDigit() }
                if (candidate.length >= 2 && lower !in ignoreWords && !looksLikeAccount && !candidate.all { it.isDigit() }) {
                    return candidate to true
                }
            }
        }

        // Often UPI apps put the person's name directly as the notification title
        val cleanTitle = title.trim()
        val lowerTitle = cleanTitle.lowercase(Locale.US)
        val looksLikeSenderCode = Regex("""^[A-Z]{2}-[A-Z0-9-]+$""").matches(cleanTitle)
        val looksLikeStatusTitle = Regex("""(?i)\b(payment|debited|credited|received|sent|paid|alert|transaction|upi)\b""").containsMatchIn(cleanTitle)
        if (cleanTitle.length in 2..45 && lowerTitle !in ignoreWords && !looksLikeSenderCode && !looksLikeStatusTitle && !cleanTitle.contains("₹") && !cleanTitle.contains("Rs", ignoreCase = true)) {
            return cleanTitle to true
        }

        val upiRefMatch = Regex("""(?:UPI\s*)?Ref\.?\s*(?:no\.?)?\s*[:#]?\s*([0-9]{6,})""", RegexOption.IGNORE_CASE).find(text)
        if (upiRefMatch != null) {
            return "UPI Ref ${upiRefMatch.groupValues[1]}" to false
        }
        if (cleanTitle.isNotEmpty() && cleanTitle.length <= 45) return cleanTitle to false
        return (if (type == "credit") "Auto Credit" else "Auto Debit") to false
    }

    private fun sha256(input: String): String {
        val bytes = MessageDigest.getInstance("SHA-256").digest(input.toByteArray())
        return bytes.joinToString("") { "%02x".format(it) }.take(16)
    }
}
