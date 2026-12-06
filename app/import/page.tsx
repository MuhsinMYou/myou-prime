"use client";

import { useState } from "react";
import { useAuth } from "@/lib/AuthContext";
import { useRouter } from "next/navigation";
import { Upload, CheckCircle, AlertCircle, TrendingUp, ArrowLeft } from "lucide-react";
import { collection, addDoc, Timestamp, writeBatch, doc, query, where, getDocs, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import Link from "next/link";

export default function ImportPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [status, setStatus] = useState<"idle" | "uploading" | "done" | "error">("idle");
  const [progress, setProgress] = useState(0);
  const [total, setTotal] = useState(0);
  const [errorMsg, setErrorMsg] = useState("");
  const [clearExisting, setClearExisting] = useState(false);
  const [isClearingOnly, setIsClearingOnly] = useState(false);

  if (loading) return null;
  if (!user) {
    router.push("/");
    return null;
  }

  const clearAllTransactions = async () => {
    // 1. Delete all transactions
    const qTx = query(
      collection(db, "transactions"),
      where("userId", "==", user.uid)
    );
    const snapTx = await getDocs(qTx);
    const docsTx = snapTx.docs;
    
    const batchSize = 400;
    if (docsTx.length > 0) {
      for (let i = 0; i < docsTx.length; i += batchSize) {
        const batch = writeBatch(db);
        const chunk = docsTx.slice(i, i + batchSize);
        for (const d of chunk) {
          batch.delete(d.ref);
        }
        await batch.commit();
      }
    }

    // 2. Reset all account balances and opening balances to 0
    const qAcc = query(
      collection(db, "accounts"),
      where("userId", "==", user.uid)
    );
    const snapAcc = await getDocs(qAcc);
    const docsAcc = snapAcc.docs;

    if (docsAcc.length > 0) {
      for (let i = 0; i < docsAcc.length; i += batchSize) {
        const batch = writeBatch(db);
        const chunk = docsAcc.slice(i, i + batchSize);
        for (const d of chunk) {
          batch.update(d.ref, {
            balance: 0,
            openingBalance: 0
          });
        }
        await batch.commit();
      }
    }

    return docsTx.length;
  };

  const handleClearOnly = async () => {
    if (!confirm("Are you sure you want to permanently delete all transactions? This action cannot be undone.")) {
      return;
    }
    
    if (!confirm("Please confirm again. All your transaction history will be wiped. Proceed?")) {
      return;
    }

    try {
      setStatus("uploading");
      setProgress(0);
      setTotal(1);
      setErrorMsg("Wiping all transactions...");
      
      const count = await clearAllTransactions();
      
      setTotal(count);
      setProgress(count);
      setIsClearingOnly(true);
      setStatus("done");
      setErrorMsg("");
    } catch (err: any) {
      setErrorMsg(err.message);
      setStatus("error");
    }
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const transactions = JSON.parse(text);

      if (!Array.isArray(transactions)) {
        throw new Error("Invalid JSON format. Expected an array of transactions.");
      }

      setStatus("uploading");
      setProgress(0);
      setTotal(transactions.length);

      if (clearExisting) {
        setProgress(0);
        setErrorMsg("Clearing existing transactions...");
        await clearAllTransactions();
        setErrorMsg("");
      }

      // Upload in batches of 400 (Firestore limit is 500 per batch)
      // Fetch existing accounts to build a name-matching map
      const accSnap = await getDocs(query(collection(db, "accounts"), where("userId", "==", user.uid)));
      const existingAccounts = accSnap.docs.map(d => d.data().name as string);

      // Build a fuzzy matcher: normalize names for comparison
      const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
      const matchAccount = (rawName: string): string => {
        // Try exact match first
        if (existingAccounts.includes(rawName)) return rawName;
        // Try normalized match
        const norm = normalize(rawName);
        const match = existingAccounts.find(a => normalize(a) === norm);
        if (match) return match;
        // Try partial / contains match
        const partial = existingAccounts.find(a => normalize(a).includes(norm) || norm.includes(normalize(a)));
        if (partial) return partial;
        // Fallback to original
        return rawName;
      };

      const batchSize = 400;
      let uploaded = 0;

      for (let i = 0; i < transactions.length; i += batchSize) {
        const batch = writeBatch(db);
        const chunk = transactions.slice(i, i + batchSize);

        for (const tx of chunk) {
          const ref = doc(collection(db, "transactions"));
          // Normalize: support both 'account' and 'account_name' fields
          const rawAccountName = tx.account || tx.account_name || "";
          const matchedAccount = matchAccount(rawAccountName);
          const { account_name, ...rest } = tx;
          batch.set(ref, {
            ...rest,
            account: matchedAccount,
            userId: user.uid,
            createdAt: Timestamp.now(),
          });
        }

        await batch.commit();
        uploaded += chunk.length;
        setProgress(uploaded);
      }

      // Recalculate and update balance for all affected accounts
      setErrorMsg("Updating account balances...");
      const allTxSnap = await getDocs(query(collection(db, "transactions"), where("userId", "==", user.uid)));
      const allTxs = allTxSnap.docs.map(d => d.data());
      const latestAccSnap = await getDocs(query(collection(db, "accounts"), where("userId", "==", user.uid)));

      for (const accDoc of latestAccSnap.docs) {
        const accData = accDoc.data();
        const accTxs = allTxs.filter((t: any) => t.account === accData.name || t.accountId === accDoc.id);
        const credits = accTxs.filter((t: any) => t.type === "credit").reduce((s: number, t: any) => s + (t.amount || 0), 0);
        const debits = accTxs.filter((t: any) => t.type === "debit").reduce((s: number, t: any) => s + (t.amount || 0), 0);
        const newBalance = (accData.openingBalance || 0) + credits - debits;
        await updateDoc(accDoc.ref, { balance: newBalance });
      }
      setErrorMsg("");

      setStatus("done");
    } catch (err: any) {
      setErrorMsg(err.message);
      setStatus("error");
    }
  };

  return (
    <div className="flex-center" style={{ minHeight: "100vh", background: "var(--bg-dark)" }}>
      <div
        className="glass-card fade-in"
        style={{ width: "100%", maxWidth: "500px", padding: "2.5rem", textAlign: "center" }}
      >
        <Link href="/dashboard" style={{ position: "absolute", top: "2rem", left: "2rem", color: "var(--text-secondary)", display: "flex", alignItems: "center", gap: "6px", fontSize: "0.85rem" }}>
          <ArrowLeft size={16} /> Dashboard
        </Link>

        <div className="flex-center" style={{ width: "56px", height: "56px", borderRadius: "16px", background: "linear-gradient(135deg, var(--primary), var(--secondary))", margin: "0 auto 1.5rem" }}>
          <Upload size={28} color="white" />
        </div>

        <h1 style={{ fontSize: "1.5rem", fontWeight: "800", marginBottom: "0.5rem" }}>Import Transactions</h1>
        <p style={{ color: "var(--text-muted)", fontSize: "0.85rem", marginBottom: "2rem" }}>
          Upload your <code style={{ background: "rgba(255,255,255,0.05)", padding: "2px 6px", borderRadius: "4px" }}>migration_data.json</code> file to import all transactions.
        </p>

        {status === "idle" && (
          <div style={{ display: "flex", flexDirection: "column", gap: "2rem" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: "1rem", alignItems: "center" }}>
              <label style={{ display: "flex", alignItems: "center", gap: "8px", cursor: "pointer", fontSize: "0.85rem", color: "var(--text-secondary)" }}>
                <input 
                  type="checkbox" 
                  checked={clearExisting} 
                  onChange={(e) => setClearExisting(e.target.checked)}
                  style={{ accentColor: "var(--primary)", width: "16px", height: "16px", cursor: "pointer" }}
                />
                Clear all existing transactions before importing
              </label>

              {clearExisting && (
                <div style={{ padding: "10px 14px", borderRadius: "10px", background: "rgba(245, 158, 11, 0.08)", border: "1px solid rgba(245, 158, 11, 0.2)", color: "#f59e0b", fontSize: "0.75rem", maxWidth: "380px", textAlign: "left", lineHeight: "1.4" }}>
                  <strong>Warning:</strong> This will delete all current transactions associated with your account before uploading the new file.
                </div>
              )}

              <label className="btn-primary" style={{ padding: "14px 28px", cursor: "pointer", display: "inline-flex", marginTop: "0.5rem" }}>
                <Upload size={18} /> Choose JSON File
                <input type="file" accept=".json" onChange={handleImport} style={{ display: "none" }} />
              </label>
            </div>
          </div>
        )}

        {status === "uploading" && (
          <div>
            <div style={{ width: "100%", height: "8px", background: "rgba(255,255,255,0.05)", borderRadius: "4px", marginBottom: "1rem", overflow: "hidden" }}>
              <div
                style={{ height: "100%", background: "linear-gradient(90deg, var(--primary), var(--secondary))", borderRadius: "4px", width: `${total > 0 ? (progress / total) * 100 : 0}%`, transition: "width 0.3s ease" }}
              />
            </div>
            <p style={{ fontSize: "0.9rem", fontWeight: "600" }}>
              {errorMsg || `Uploading... ${progress} / ${total}`}
            </p>
            <p style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginTop: "4px" }}>Do not close this page</p>
          </div>
        )}

        {status === "done" && (
          <div>
            <CheckCircle size={48} color="#10b981" style={{ margin: "0 auto 1rem" }} />
            <p style={{ fontSize: "1rem", fontWeight: "700", color: "#10b981", marginBottom: "0.5rem" }}>
              {isClearingOnly ? "Database Wiped Successfully!" : "Import Complete!"}
            </p>
            <p style={{ fontSize: "0.85rem", color: "var(--text-secondary)", marginBottom: "1.5rem" }}>
              {isClearingOnly ? `${total} transactions deleted.` : `${total} transactions uploaded successfully.`}
            </p>
            <button className="btn-primary" onClick={() => { router.push("/dashboard"); setIsClearingOnly(false); }} style={{ padding: "12px 28px" }}>
              Go to Dashboard
            </button>
          </div>
        )}

        {status === "error" && (
          <div>
            <AlertCircle size={48} color="var(--accent)" style={{ margin: "0 auto 1rem" }} />
            <p style={{ fontSize: "0.9rem", fontWeight: "600", color: "var(--accent)", marginBottom: "0.5rem" }}>
              {isClearingOnly ? "Wipe Failed" : "Import Failed"}
            </p>
            <p style={{ fontSize: "0.8rem", color: "var(--text-muted)", marginBottom: "1rem" }}>{errorMsg}</p>
            <button className="btn-primary" onClick={() => { setStatus("idle"); setIsClearingOnly(false); }} style={{ padding: "10px 24px" }}>
              Try Again
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
