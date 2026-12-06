"use client";

import { useState, useEffect } from "react";
import { X, Building2, CreditCard, Wallet, Banknote, Target } from "lucide-react";
import { addAccount, updateAccount, type Account } from "@/lib/dataManager";

interface AddAccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  userId: string;
  editingAccount?: Account | null;
}

const ACCOUNT_TYPES = [
  { value: "bank", label: "Bank Account", icon: <Building2 size={16} /> },
  { value: "credit_card", label: "Credit Card", icon: <CreditCard size={16} /> },
  { value: "loan", label: "Loan", icon: <Banknote size={16} /> },
  { value: "wallet", label: "Digital Wallet", icon: <Wallet size={16} /> },
];

const PRESET_COLORS = [
  "#6366f1", "#a855f7", "#ec4899", "#f43f5e", 
  "#f59e0b", "#10b981", "#14b8a6", "#3b82f6",
  "#64748b", "#8b5cf6"
];

export default function AddAccountModal({ isOpen, onClose, userId, editingAccount }: AddAccountModalProps) {
  const [name, setName] = useState("");
  const [type, setType] = useState<"bank" | "credit_card" | "loan" | "wallet">("bank");
  const [color, setColor] = useState(PRESET_COLORS[0]);
  const [limit, setLimit] = useState("");
  const [openingBalance, setOpeningBalance] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (editingAccount) {
      setName(editingAccount.name);
      setType(editingAccount.type as any);
      setColor(editingAccount.color);
      setLimit(editingAccount.limit ? String(editingAccount.limit) : "");
      setOpeningBalance(editingAccount.openingBalance ? String(editingAccount.openingBalance) : "");
    } else {
      setName("");
      setType("bank");
      setColor(PRESET_COLORS[0]);
      setLimit("");
      setOpeningBalance("");
    }
  }, [editingAccount, isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("Account name is required");
      return;
    }

    setError("");
    setLoading(true);

    try {
      const accountData: any = {
        name: name.trim(),
        type,
        color,
        balance: 0, // Initial balance starts at 0, transactions compute net balance
        openingBalance: openingBalance ? parseFloat(openingBalance) : 0,
        userId,
      };

      if (limit) {
        accountData.limit = parseFloat(limit);
      }

      if (editingAccount?.id) {
        // Exclude balance/userId from updates usually, but we update the defined fields.
        await updateAccount(editingAccount.id, accountData);
      } else {
        await addAccount(accountData);
      }

      onClose();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const inputStyle: React.CSSProperties = {
    width: "100%",
    padding: "11px 12px 11px 38px",
    borderRadius: "10px",
    background: "rgba(255,255,255,0.05)",
    border: "1px solid var(--border-dim)",
    color: "white",
    fontSize: "0.875rem",
    outline: "none",
  };

  const labelStyle: React.CSSProperties = {
    fontSize: "0.75rem",
    fontWeight: "600",
    color: "var(--text-secondary)",
    marginBottom: "6px",
    display: "block",
  };

  if (!isOpen) return null;

  return (
      <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.6)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000,
            animation: "fadeIn 0.2s ease",
          }}
          onClick={onClose}
        >
          <div
            className="glass-card"
            style={{ width: "100%", maxWidth: "480px", padding: "2.5rem", borderRadius: "24px", animation: "slideUp 0.2s ease" }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.5rem" }}>
              <h2 style={{ fontSize: "1.25rem", fontWeight: "800" }}>{editingAccount ? "Edit Account" : "Add Account"}</h2>
              <button onClick={onClose} style={{ background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={20} />
              </button>
            </div>

            {/* Type Grid */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px", marginBottom: "1.5rem" }}>
              {ACCOUNT_TYPES.map((t) => (
                <button
                  key={t.value}
                  type="button"
                  onClick={() => setType(t.value as any)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    padding: "10px",
                    borderRadius: "8px",
                    border: "1px solid",
                    borderColor: type === t.value ? "var(--primary)" : "var(--border-dim)",
                    background: type === t.value ? "rgba(99,102,241,0.15)" : "transparent",
                    color: type === t.value ? "white" : "var(--text-muted)",
                    cursor: "pointer",
                    fontSize: "0.85rem",
                    transition: "all 0.2s ease",
                  }}
                >
                  <div style={{ color: type === t.value ? "var(--primary)" : "var(--text-muted)" }}>
                    {t.icon}
                  </div>
                  {t.label}
                </button>
              ))}
            </div>

            <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
              {error && (
                <div style={{ padding: "10px", borderRadius: "8px", background: "rgba(244, 63, 94, 0.1)", border: "1px solid rgba(244, 63, 94, 0.2)", color: "var(--accent)", fontSize: "0.8rem" }}>
                  {error}
                </div>
              )}

              {/* Name */}
              <div>
                <label style={labelStyle}>Account Name</label>
                <div style={{ position: "relative" }}>
                  <Building2 size={16} style={{ position: "absolute", left: "12px", top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }} />
                  <input type="text" required placeholder="e.g. State Bank of India" value={name} onChange={(e) => setName(e.target.value)} style={inputStyle} />
                </div>
              </div>

              {/* Opening Balance */}
              <div>
                <label style={labelStyle}>Opening Balance (₹)</label>
                <div style={{ position: "relative" }}>
                  <Wallet size={16} style={{ position: "absolute", left: "12px", top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }} />
                  <input type="number" step="0.01" placeholder="e.g. 498.26" value={openingBalance} onChange={(e) => setOpeningBalance(e.target.value)} style={inputStyle} />
                </div>
                <p style={{ fontSize: "0.65rem", color: "var(--text-muted)", marginTop: "4px" }}>Starting balance before any imported transactions.</p>
              </div>

              {/* Monthly Limit / Budget for all types */}
              <div>
                <label style={labelStyle}>Monthly Limit / Budget (₹)</label>
                <div style={{ position: "relative" }}>
                  <Target size={16} style={{ position: "absolute", left: "12px", top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }} />
                  <input type="number" step="1" placeholder="e.g. 50000" value={limit} onChange={(e) => setLimit(e.target.value)} style={inputStyle} />
                </div>
                <p style={{ fontSize: "0.65rem", color: "var(--text-muted)", marginTop: "4px" }}>Set a monthly spending limit to track your budget.</p>
              </div>

              {/* Color Picker */}
              <div>
                <label style={labelStyle}>Theme Color</label>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", background: "rgba(255,255,255,0.03)", padding: "12px", borderRadius: "10px", border: "1px solid var(--border-dim)" }}>
                  {PRESET_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setColor(c)}
                      style={{
                        width: "24px",
                        height: "24px",
                        borderRadius: "50%",
                        background: c,
                        border: color === c ? "2px solid white" : "2px solid transparent",
                        cursor: "pointer",
                        outline: color === c ? `2px solid ${c}` : "none",
                        outlineOffset: "2px",
                        transition: "all 0.1s ease",
                      }}
                    />
                  ))}
                </div>
              </div>

              <button type="submit" disabled={loading} className="btn-primary" style={{ marginTop: "0.5rem", padding: "12px" }}>
                {loading ? "Saving..." : editingAccount ? "Save Changes" : "Create Account"}
              </button>
            </form>
          </div>
        </div>
  );
}
