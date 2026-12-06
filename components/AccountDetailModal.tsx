"use client";

import React, { useMemo } from "react";
import { X, TrendingUp, TrendingDown, Wallet, Pencil, Trash2, RefreshCw } from "lucide-react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  LabelList,
} from "recharts";
import { formatCurrency, type Transaction, type Account, reconcileTransactions, deleteAccount } from "@/lib/dataManager";
import { useState } from "react";

interface AccountDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  account: Account | null;
  transactions: Transaction[];
  onManage: (account: Account) => void;
}

export default function AccountDetailModal({
  isOpen,
  onClose,
  account,
  transactions,
  onManage,
}: AccountDetailModalProps) {
  const [isDeleting, setIsDeleting] = useState(false);

  const handleDelete = async () => {
    if (!account || isDeleting) return;
    if (!confirm(`Are you sure you want to delete "${account.name}"? This will also PERMANENTLY delete all associated transactions.`)) {
      return;
    }

    setIsDeleting(true);
    try {
      await deleteAccount(account.id!);
      onClose();
      window.location.reload();
    } catch (err) {
      console.error(err);
      alert("Failed to delete account.");
    } finally {
      setIsDeleting(false);
    }
  };

  const accountStats = useMemo(() => {
    if (!account) return null;

    const accTxns = transactions.filter(
      (t: any) => t.accountId === account.id || t.account === account.name
    );

    const income = accTxns
      .filter((t) => t.type === "credit")
      .reduce((s, t) => s + t.amount, 0);
    const outcome = accTxns
      .filter((t) => t.type === "debit")
      .reduce((s, t) => s + t.amount, 0);
    
    const totalIncome = (account.openingBalance || 0) + income;
    const balance = totalIncome - outcome;

    // Monthly data for chart
    const months: Record<string, number> = {};
    const sortedTxns = [...accTxns].sort((a, b) => a.date.localeCompare(b.date));
    
    let runningBalance = account.openingBalance || 0;
    const chartData = sortedTxns.map((t) => {
      runningBalance += t.type === "credit" ? t.amount : -t.amount;
      return {
        date: t.date,
        month: t.month,
        balance: runningBalance,
      };
    });

    // Group only unique months for a cleaner view if data is dense
    const monthlyData: any[] = [];
    const processedMonths = new Set();
    chartData.forEach((d) => {
      if (!processedMonths.has(d.month)) {
        processedMonths.add(d.month);
        monthlyData.push({
          name: new Date(d.date).toLocaleString("default", { month: "short" }),
          balance: d.balance,
          fullMonth: d.month,
        });
      } else {
        // Update the last entry for that month
        const index = monthlyData.findIndex((m) => m.fullMonth === d.month);
        monthlyData[index].balance = d.balance;
      }
    });

    return {
      income: totalIncome,
      outcome,
      balance,
      monthlyData: monthlyData.slice(-12), // Last 12 months
    };
  }, [account, transactions]);

  const [isReconciling, setIsReconciling] = useState(false);

  const handleReconcile = async () => {
    if (!account || isReconciling) return;
    
    setIsReconciling(true);
    try {
      const res = await fetch("/sync_data.json");
      if (!res.ok) throw new Error("Failed to fetch repair data");
      const REPAIR_DATA = await res.json();

      const isSBI = account.name.includes("SBI") || account.name.includes("State Bank");
      const isKGB = account.name.includes("KGB") || account.name.includes("Kerala Gramin");
      
      const dataKey = isSBI ? "sbi" : isKGB ? "kgb" : null;
      
      if (!dataKey || !REPAIR_DATA[dataKey]) {
        alert(`No repair data found for "${account.name}".`);
        return;
      }

      if (!confirm(`This will delete and re-import ${REPAIR_DATA[dataKey].length} transactions for ${account.name} to fix the ordering. Proceed?`)) {
        setIsReconciling(false);
        return;
      }

      await reconcileTransactions(account.id!, account.name, account.userId, REPAIR_DATA[dataKey]);
      alert("Success! Transaction history has been repaired and ordered.");
      window.location.reload(); 
    } catch (err) {
      console.error(err);
      alert("Failed to repair history. Please ensure the reconstruction server is ready.");
    } finally {
      setIsReconciling(false);
    }
  };

  if (!isOpen || !account || !accountStats) return null;

  const name = account?.name?.toLowerCase() || "";
  const isSBI = name.includes("sbi") || name.includes("state bank");
  const isKGB = name.includes("kgb") || name.includes("gramin");
  const showRepair = isSBI || isKGB;

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.7)",
        backdropFilter: "blur(8px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 1001,
        animation: "fadeIn 0.3s ease",
      }}
    >
      <div 
        className="glass-card" 
        style={{ 
          width: "90%", 
          maxWidth: "1000px", 
          maxHeight: "90vh", 
          overflow: "hidden", 
          display: "flex", 
          flexDirection: "column",
          padding: "2.5rem",
          borderRadius: "24px",
          border: "1px solid rgba(255,255,255,0.05)",
          boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.5)",
          position: "relative"
        }}
      >
        {/* Background glow matching account color */}
        <div 
          style={{ 
            position: "absolute", 
            top: "-100px", 
            right: "-100px", 
            width: "300px", 
            height: "300px", 
            background: account.color, 
            filter: "blur(120px)", 
            opacity: 0.1,
            pointerEvents: "none"
          }} 
        />

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "2rem", position: "relative", zIndex: 1 }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "4px" }}>
              <div style={{ width: "12px", height: "12px", borderRadius: "50%", background: account.color }} />
              <h2 style={{ fontSize: "1.75rem", fontWeight: "800", color: "white" }}>{account.name}</h2>
            </div>
            <p style={{ fontSize: "0.85rem", color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "1px" }}>
              {account.type.replace("_", " ")}
            </p>
          </div>
          <button onClick={onClose} style={{ background: "rgba(255,255,255,0.05)", border: "none", color: "white", padding: "8px", borderRadius: "50%", cursor: "pointer" }}>
            <X size={20} />
          </button>
        </div>

        <div style={{ display: "flex", gap: "3rem", position: "relative", zIndex: 1 }}>
          {/* Left Column: Stats */}
          <div style={{ flex: "1", display: "flex", flexDirection: "column", gap: "1.5rem" }}>
            <div style={{ background: "rgba(255,255,255,0.03)", padding: "1.5rem", borderRadius: "16px", border: "1px solid var(--border-dim)" }}>
              <p style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginBottom: "8px", fontWeight: "600" }}>CURRENT BALANCE</p>
              <h3 style={{ fontSize: "2rem", fontWeight: "800", color: "white" }}>{formatCurrency(accountStats.balance)}</h3>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
              <div style={{ background: "rgba(16, 185, 129, 0.05)", padding: "1.25rem", borderRadius: "16px", border: "1px solid rgba(16, 185, 129, 0.1)" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "8px", color: "#10b981", marginBottom: "10px" }}>
                  <TrendingUp size={16} />
                  <span style={{ fontSize: "0.7rem", fontWeight: "700" }}>INCOME</span>
                </div>
                <p style={{ fontSize: "1.1rem", fontWeight: "700", color: "white" }}>{formatCurrency(accountStats.income)}</p>
              </div>
              <div style={{ background: "rgba(244, 63, 94, 0.05)", padding: "1.25rem", borderRadius: "16px", border: "1px solid rgba(244, 63, 94, 0.1)" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "8px", color: "var(--accent)", marginBottom: "10px" }}>
                  <TrendingDown size={16} />
                  <span style={{ fontSize: "0.7rem", fontWeight: "700" }}>EXPENSE</span>
                </div>
                <p style={{ fontSize: "1.1rem", fontWeight: "700", color: "white" }}>{formatCurrency(accountStats.outcome)}</p>
              </div>
            </div>

            <div style={{ display: "flex", gap: "10px", marginTop: "auto" }}>
              <button 
                onClick={() => onManage(account)}
                className="btn-primary" 
                style={{ flex: 2, justifyContent: "center", gap: "10px" }}
              >
                <Pencil size={16} /> Manage Bank
              </button>
              <button 
                onClick={handleDelete}
                disabled={isDeleting}
                style={{ 
                  flex: 1, 
                  background: "rgba(255,255,255,0.05)", 
                  border: "1px solid rgba(244, 63, 94, 0.2)", 
                  color: "#f43f5e", 
                  borderRadius: "12px", 
                  display: "flex", 
                  alignItems: "center", 
                  justifyContent: "center", 
                  gap: "8px", 
                  cursor: "pointer",
                  fontSize: "0.85rem",
                  fontWeight: "600"
                }}
              >
                <Trash2 size={16} /> Delete
              </button>
            </div>
          </div>

          {/* Right Column: Trend Graph */}
          <div style={{ flex: "1.5", background: "rgba(0,0,0,0.2)", padding: "2rem", borderRadius: "20px", border: "1px solid rgba(255,255,255,0.02)" }}>
            <h4 style={{ fontSize: "0.9rem", fontWeight: "600", color: "var(--text-secondary)", marginBottom: "1.5rem" }}>Balance Trend</h4>
            <div style={{ height: "300px", width: "100%" }}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={accountStats.monthlyData} margin={{ top: 30, right: 30, left: 20, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.05)" />
                  <XAxis 
                    dataKey="name" 
                    axisLine={{ stroke: "rgba(255,255,255,0.1)" }} 
                    tickLine={false} 
                    tick={{ fill: "#64748b", fontSize: 10 }} 
                    interval={0}
                    angle={-45}
                    textAnchor="end"
                    height={60}
                  />
                  <YAxis 
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: "#64748B", fontSize: 10 }}
                    tickFormatter={(val) => val >= 1000 ? `${(val / 1000).toFixed(1)}k` : val}
                  />
                  <Tooltip 
                    contentStyle={{ background: "#1a1a2e", border: "1px solid rgba(255,255,255,0.1)", borderRadius: "10px" }}
                    itemStyle={{ color: account.color }}
                    formatter={(val: any) => [formatCurrency(val), "Balance"]}
                  />
                  <Line 
                    type="monotone" 
                    dataKey="balance" 
                    stroke={account.color} 
                    strokeWidth={4} 
                    dot={{ r: 6, fill: account.color, strokeWidth: 2, stroke: "#111" }} 
                    activeDot={{ r: 8, strokeWidth: 0 }}
                  >
                    <LabelList 
                      dataKey="balance" 
                      position="top" 
                      offset={12}
                      content={(props: any) => {
                        const { x, y, value } = props;
                        return (
                          <text x={x} y={y - 10} fill={account.color} fontSize={10} fontWeight="700" textAnchor="middle">
                            {value >= 1000 ? `${(value / 1000).toFixed(1)}k` : Math.round(value)}
                          </text>
                        );
                      }}
                    />
                  </Line>
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
