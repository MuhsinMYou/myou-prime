package com.myou.prime.listener

import android.content.ComponentName
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.os.PowerManager
import android.provider.Settings
import android.view.View
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.Switch
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import java.util.concurrent.Executors

class MainActivity : AppCompatActivity() {

    private val executor = Executors.newSingleThreadExecutor()
    private var autoCheckedUpdate = false

    private lateinit var tvPermissionStatus: TextView
    private lateinit var btnGrantPermission: Button
    private lateinit var btnDisableBatteryOpt: Button
    private lateinit var switchEnabled: Switch
    private lateinit var layoutLogin: LinearLayout
    private lateinit var layoutSignedIn: LinearLayout
    private lateinit var etEmail: EditText
    private lateinit var etPassword: EditText
    private lateinit var btnSignIn: Button
    private lateinit var tvAccountInfo: TextView
    private lateinit var btnSyncNow: Button
    private lateinit var btnSignOut: Button
    private lateinit var tvRecentLogs: TextView
    private lateinit var tvVersionLabel: TextView
    private lateinit var etUpdateUrl: EditText
    private lateinit var btnCheckUpdate: Button

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        tvPermissionStatus = findViewById(R.id.tvPermissionStatus)
        btnGrantPermission = findViewById(R.id.btnGrantPermission)
        btnDisableBatteryOpt = findViewById(R.id.btnDisableBatteryOpt)
        switchEnabled = findViewById(R.id.switchEnabled)
        layoutLogin = findViewById(R.id.layoutLogin)
        layoutSignedIn = findViewById(R.id.layoutSignedIn)
        etEmail = findViewById(R.id.etEmail)
        etPassword = findViewById(R.id.etPassword)
        btnSignIn = findViewById(R.id.btnSignIn)
        tvAccountInfo = findViewById(R.id.tvAccountInfo)
        btnSyncNow = findViewById(R.id.btnSyncNow)
        btnSignOut = findViewById(R.id.btnSignOut)
        tvRecentLogs = findViewById(R.id.tvRecentLogs)
        tvVersionLabel = findViewById(R.id.tvVersionLabel)
        etUpdateUrl = findViewById(R.id.etUpdateUrl)
        btnCheckUpdate = findViewById(R.id.btnCheckUpdate)

        tvVersionLabel.text = "App Updates (v${AppUpdater.getCurrentVersionName(this)})"
        etUpdateUrl.setText(Prefs.getUpdateBaseUrl(this))

        btnCheckUpdate.setOnClickListener {
            val url = etUpdateUrl.text.toString().trim()
            Prefs.setUpdateBaseUrl(this, url)
            checkForAppUpdate(silentIfLatest = false)
        }

        switchEnabled.isChecked = Prefs.isEnabled(this)
        switchEnabled.setOnCheckedChangeListener { _, isChecked ->
            Prefs.setEnabled(this, isChecked)
            refreshUI()
        }

        btnGrantPermission.setOnClickListener {
            startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
        }

        btnDisableBatteryOpt.setOnClickListener {
            val intent = Intent(
                Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
                Uri.parse("package:$packageName")
            )
            startActivity(intent)
        }

        btnSignIn.setOnClickListener {
            val email = etEmail.text.toString().trim()
            val password = etPassword.text.toString()
            if (email.isEmpty() || password.isEmpty()) {
                Toast.makeText(this, "Enter email and password", Toast.LENGTH_SHORT).show()
                return@setOnClickListener
            }
            btnSignIn.isEnabled = false
            btnSignIn.text = "Signing in..."
            executor.execute {
                val res = FirebaseClient.signIn(applicationContext, email, password)
                runOnUiThread {
                    btnSignIn.isEnabled = true
                    btnSignIn.text = "Sign In to MYou Prime"
                    Toast.makeText(this, res.message, Toast.LENGTH_SHORT).show()
                    refreshUI()
                }
            }
        }

        btnSyncNow.setOnClickListener {
            btnSyncNow.isEnabled = false
            executor.execute {
                FirebaseClient.fetchAccounts(applicationContext)
                val flushed = FirebaseClient.flushPending(applicationContext)
                runOnUiThread {
                    btnSyncNow.isEnabled = true
                    Toast.makeText(this, "Synced ($flushed pending sent)", Toast.LENGTH_SHORT).show()
                    refreshUI()
                }
            }
        }

        btnSignOut.setOnClickListener {
            Prefs.clearAuth(this)
            refreshUI()
        }
    }

    override fun onResume() {
        super.onResume()
        refreshUI()
        if (!autoCheckedUpdate) {
            autoCheckedUpdate = true
            checkForAppUpdate(silentIfLatest = true)
        }
    }

    private fun checkForAppUpdate(silentIfLatest: Boolean) {
        val url = Prefs.getUpdateBaseUrl(this)
        if (!silentIfLatest) {
            btnCheckUpdate.isEnabled = false
            btnCheckUpdate.text = "Checking..."
        }
        executor.execute {
            val info = AppUpdater.checkForUpdate(applicationContext, url)
            runOnUiThread {
                btnCheckUpdate.isEnabled = true
                btnCheckUpdate.text = "Check for Update"
                if (info != null) {
                    showUpdateDialog(info)
                } else if (!silentIfLatest) {
                    Toast.makeText(this, "You're on the latest version.", Toast.LENGTH_SHORT).show()
                }
            }
        }
    }

    private fun showUpdateDialog(info: AppUpdateInfo) {
        AlertDialog.Builder(this)
            .setTitle("Update Available (v${info.versionName})")
            .setMessage(info.notes.ifBlank { "A newer version of MYou Prime Listener is ready." })
            .setPositiveButton("Download & Install") { _, _ ->
                btnCheckUpdate.isEnabled = false
                btnCheckUpdate.text = "Downloading..."
                executor.execute {
                    val (ok, msg) = AppUpdater.downloadAndInstall(applicationContext, info.apkUrl)
                    runOnUiThread {
                        btnCheckUpdate.isEnabled = true
                        btnCheckUpdate.text = "Check for Update"
                        if (!ok) {
                            Toast.makeText(this, msg, Toast.LENGTH_LONG).show()
                        }
                    }
                }
            }
            .setNegativeButton("Later", null)
            .show()
    }

    private fun refreshUI() {
        val hasAccess = isNotificationServiceEnabled()
        val enabled = Prefs.isEnabled(this)

        tvPermissionStatus.text = when {
            !hasAccess -> "Status: Notification Access Required"
            !enabled -> "Status: Paused"
            else -> "Status: Active & Listening"
        }
        btnGrantPermission.visibility = if (hasAccess) View.GONE else View.VISIBLE
        val pm = getSystemService(POWER_SERVICE) as PowerManager
        val ignoringBattery = pm.isIgnoringBatteryOptimizations(packageName)
        btnDisableBatteryOpt.visibility = if (ignoringBattery) View.GONE else View.VISIBLE

        if (Prefs.isSignedIn(this)) {
            layoutLogin.visibility = View.GONE
            layoutSignedIn.visibility = View.VISIBLE
            val accounts = Prefs.getAccounts(this)
            val pending = Prefs.getPending(this)
            tvAccountInfo.text = "Signed in: ${Prefs.getEmail(this)}\nAccounts synced: ${accounts.size} | Pending queue: ${pending.size}"
        } else {
            layoutLogin.visibility = View.VISIBLE
            layoutSignedIn.visibility = View.GONE
        }

        val logs = Prefs.getRecentLogs(this)
        tvRecentLogs.text = if (logs.isEmpty()) {
            "No transactions captured yet."
        } else {
            logs.joinToString("\n")
        }
    }

    private fun isNotificationServiceEnabled(): Boolean {
        val flat = Settings.Secure.getString(contentResolver, "enabled_notification_listeners") ?: return false
        val cn = ComponentName(this, TransactionNotificationService::class.java).flattenToString()
        return flat.contains(cn)
    }
}
