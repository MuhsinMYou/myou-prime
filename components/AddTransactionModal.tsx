"use client";

import { useEffect, useState, useMemo } from "react";
import { X, Calendar, DollarSign, FileText, Tag, Building2 } from "lucide-react";
import { addTransaction, updateTransaction, addCustomCategory, CATEGORIES, getMonthKey, type Transaction } from "@/lib/dataManager";

import DescriptionAutocomplete from "@/components/DescriptionAutocomplete";

interface AddTransactionModalProps {
  isOpen: boolean;
  onClose: () => void;
  userId: string;
  accounts: any[];
  editingTransaction?: Transaction | null;
  suggestions?: string[];
  categories?: string[];
}

export default function AddTransactionModal({ isOpen, onClose, userId, accounts, editingTransaction, suggestions, categories = CATEGORIES }: AddTransactionModalProps) {
  const cleanCategories = useMemo(() => {
    const list = categories && categories.length > 0 ? categories : CATEGORIES;
    const withoutOther = list.filter(c => c.toLowerCase() !== "other");
    const unique = Array.from(new Set(withoutOther)).sort((a, b) => a.localeCompare(b));
    return [...unique, "Other"];
  }, [categories]);

  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [type, setType] = useState<"credit" | "debit">("debit");
  const [category, setCategory] = useState(cleanCategories[0] || "Other");
  const [customCategory, setCustomCategory] = useState("");
  const [accountId, setAccountId] = useState(accounts.length > 0 ? (typeof accounts[0] === 'string' ? accounts[0] : accounts[0].id) : "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (editingTransaction) {
      setDate(editingTransaction.date);
      setDescription(editingTransaction.description);
      setAmount(String(editingTransaction.amount));
      setType(editingTransaction.type);
      setAccountId(editingTransaction.accountId);

      const isKnown = cleanCategories.some(c => c.toLowerCase() === (editingTransaction.category || "").toLowerCase()) && editingTransaction.category !== "Other";
      if (isKnown) {
        setCategory(editingTransaction.category);
        setCustomCategory("");
      } else {
        setCategory("Other");
        setCustomCategory(editingTransaction.category === "Other" ? "" : editingTransaction.category);
      }
    } else {
      setDate(new Date().toISOString().split("T")[0]);
      setDescription("");
      setAmount("");
      setType("debit");
      setCategory(cleanCategories[0] || "Other");
      setCustomCategory("");
      setAccountId(accounts.length > 0 ? (typeof accounts[0] === 'string' ? accounts[0] : accounts[0].id) : "");
    }
  }, [editingTransaction, isOpen, accounts, cleanCategories]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const selectedAccount = accounts.find(a => (typeof a === 'string' ? a : a.id) === accountId);
      const accountName = typeof selectedAccount === 'string' ? selectedAccount : selectedAccount?.name || "";

      const finalCategory = category === "Other" ? (customCategory.trim() || "Other") : category;

      // Auto-save new custom category to Firestore for future dropdown listing
      if (category === "Other" && customCategory.trim() && userId) {
        const trimmed = customCategory.trim();
        try {
          await addCustomCategory(userId, trimmed);
        } catch (catErr) {
          console.error("Failed to auto-save custom category:", catErr);
        }
      }

      if (editingTransaction?.id) {
        await updateTransaction(editingTransaction.id, {
          date,
          description,
          amount: parseFloat(amount),
          type,
          category: finalCategory,
          accountId,
          account: accountName,
          month: getMonthKey(date),
        });
      } else {
        await addTransaction({
          date,
          description,
          amount: parseFloat(amount),
          type,
          category: finalCategory,
          accountId,
          account: accountName,
          month: getMonthKey(date),
          userId,
        });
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

  const selectStyle: React.CSSProperties = {
    ...inputStyle,
    paddingLeft: "38px",
    appearance: "none" as const,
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
        background: "rgba(5, 5, 12, 0.72)",
        backdropFilter: "blur(14px)",
        WebkitBackdropFilter: "blur(14px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px",
        zIndex: 9500,
        animation: "fadeIn 0.2s ease",
      }}
      onClick={onClose}
    >
      <div
        className="glass-card modal-card-blur"
        style={{
          width: "100%",
          maxWidth: "480px",
          maxHeight: "90vh",
          overflowY: "auto",
          padding: "2rem",
          borderRadius: "24px",
          background: "rgba(18, 18, 34, 0.78)",
          backdropFilter: "blur(24px)",
          WebkitBackdropFilter: "blur(24px)",
          border: "1px solid rgba(255, 255, 255, 0.14)",
          boxShadow: "0 20px 50px rgba(0, 0, 0, 0.6)",
          animation: "slideUp 0.2s ease",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.5rem" }}>
          <h2 style={{ fontSize: "1.25rem", fontWeight: "800" }}>{editingTransaction ? "Edit Transaction" : "Add Transaction"}</h2>
          <button onClick={onClose} style={{ background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
            <X size={20} />
          </button>
        </div>

        {/* Type Toggle */}
        <div style={{ display: "flex", gap: "0.5rem", marginBottom: "1.5rem", background: "rgba(255,255,255,0.03)", borderRadius: "10px", padding: "4px" }}>
          <button
            type="button"
            onClick={() => setType("debit")}
            style={{
              flex: 1,
              padding: "10px",
              borderRadius: "8px",
              border: "none",
              cursor: "pointer",
              fontWeight: "600",
              fontSize: "0.875rem",
              background: type === "debit" ? "rgba(244, 63, 94, 0.15)" : "transparent",
              color: type === "debit" ? "var(--accent)" : "var(--text-muted)",
              transition: "all 0.2s ease",
            }}
          >
            Expense
          </button>
          <button
            type="button"
            onClick={() => setType("credit")}
            style={{
              flex: 1,
              padding: "10px",
              borderRadius: "8px",
              border: "none",
              cursor: "pointer",
              fontWeight: "600",
              fontSize: "0.875rem",
              background: type === "credit" ? "rgba(16, 185, 129, 0.15)" : "transparent",
              color: type === "credit" ? "#10b981" : "var(--text-muted)",
              transition: "all 0.2s ease",
            }}
          >
            Income
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          {error && (
            <div style={{ padding: "10px", borderRadius: "8px", background: "rgba(244, 63, 94, 0.1)", border: "1px solid rgba(244, 63, 94, 0.2)", color: "var(--accent)", fontSize: "0.8rem" }}>
              {error}
            </div>
          )}

          {/* Amount */}
          <div>
            <label style={labelStyle}>Amount (₹)</label>
            <div style={{ position: "relative" }}>
              <DollarSign size={16} style={{ position: "absolute", left: "12px", top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }} />
              <input type="number" step="0.01" required placeholder="0.00" value={amount} onChange={(e) => setAmount(e.target.value)} style={inputStyle} />
            </div>
          </div>

          {/* Description */}
          <div>
            <label style={labelStyle}>Description</label>
            <div style={{ position: "relative" }}>
              <FileText size={16} style={{ position: "absolute", left: "12px", top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)", zIndex: 1 }} />
              <DescriptionAutocomplete
                value={description}
                onChange={(val) => setDescription(val)}
                suggestions={suggestions}
                placeholder="e.g. Grocery shopping"
                required
                style={inputStyle}
              />
            </div>
          </div>

          {/* Date & Category Row */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
            <div>
              <label style={labelStyle}>Date</label>
              <div style={{ position: "relative" }}>
                <Calendar size={16} style={{ position: "absolute", left: "12px", top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }} />
                <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} style={inputStyle} />
              </div>
            </div>
            <div>
              <label style={labelStyle}>Category</label>
              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                <div style={{ position: "relative" }}>
                  <Tag size={16} style={{ position: "absolute", left: "12px", top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)", zIndex: 1 }} />
                  <select required value={category} onChange={(e) => setCategory(e.target.value)} style={selectStyle}>
                    {cleanCategories.map((cat) => (
                      <option key={cat} value={cat} style={{ background: "#1a1a2e" }}>{cat}</option>
                    ))}
                  </select>
                </div>
                {category === "Other" && (
                  <div style={{ position: "relative" }}>
                    <input
                      type="text"
                      required
                      placeholder="Type custom category..."
                      value={customCategory}
                      onChange={(e) => setCustomCategory(e.target.value)}
                      style={{ ...inputStyle, paddingLeft: "12px" }}
                    />
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Account */}
          <div>
            <label style={labelStyle}>Account</label>
            <div style={{ position: "relative" }}>
              <Building2 size={16} style={{ position: "absolute", left: "12px", top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)", zIndex: 1 }} />
              <select required value={accountId} onChange={(e) => setAccountId(e.target.value)} style={selectStyle}>
                {accounts.map((acc) => (
                  <option key={typeof acc === 'string' ? acc : acc.id} value={typeof acc === 'string' ? acc : acc.id} style={{ background: "#1a1a2e" }}>
                    {typeof acc === 'string' ? acc : acc.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button type="submit" disabled={loading} className="btn-primary" style={{ marginTop: "0.5rem", padding: "12px" }}>
            {loading ? "Saving..." : editingTransaction ? "Save Changes" : "Add Transaction"}
          </button>
        </form>
      </div>
    </div>
  );
}
