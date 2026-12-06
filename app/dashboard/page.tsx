"use client";

import { useEffect, useState, useMemo, useRef } from "react";
import { useAuth } from "@/lib/AuthContext";
import { useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Wallet,
  ArrowUpRight,
  ArrowDownLeft,
  History,
  CreditCard,
  TrendingUp,
  LogOut,
  User as UserIcon,
  Search,
  Trash2,
  Edit2,
  ChevronDown,
  ArrowDown,
  ArrowUp,
  Filter,
  XCircle,
  Pencil,
  Plus,
  Check,
  X,
  Settings,
  Target,
  AlertTriangle,
  ArrowRightCircle,
  Tag,
} from "lucide-react";
import {
  subscribeToTransactions,
  formatCurrency,
  getCategoryTotals,
  getMonthlyTotals,
  getAvailableMonths,
  deleteTransaction,
  subscribeToAccounts,
  addAccount,
  updateAccount,
  addTransaction,
  updateTransaction,
  migrateTransactionsBatch,
  subscribeToCategories,
  addCustomCategory,
  setAccountCurrentBalance,
  CATEGORIES,
  type Transaction,
  type Account,
} from "@/lib/dataManager";

// Helper to format date for display
const formatDateDisplay = (dateStr: string) => {
  if (!dateStr) return "";
  const [year, month, day] = dateStr.split("-");
  return `${day}-${month}-${year}`;
};

const getTxTime = (t: any): number => {
  if (!t) return 0;
  if (t.createdAt?.toMillis && typeof t.createdAt.toMillis === "function") {
    return t.createdAt.toMillis();
  }
  if (typeof t.createdAt?.seconds === "number") {
    return t.createdAt.seconds * 1000 + (t.createdAt.nanoseconds || 0) / 1000000;
  }
  if (typeof t.createdAt === "number") {
    return t.createdAt;
  }
  if (typeof t.createdAt === "string") {
    const parsed = new Date(t.createdAt).getTime();
    return isNaN(parsed) ? 0 : parsed;
  }
  return 0;
};

import AddTransactionModal from "@/components/AddTransactionModal";
import AddAccountModal from "@/components/AddAccountModal";
import AccountDetailModal from "@/components/AccountDetailModal";
import DescriptionAutocomplete from "@/components/DescriptionAutocomplete";
import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
  LineChart,
  Line,
} from "recharts";

const PIE_COLORS = ["#6366f1", "#a855f7", "#f43f5e", "#f59e0b", "#10b981", "#3b82f6", "#ec4899", "#14b8a6", "#8b5cf6", "#ef4444"];

// Dynamic greeting based on time of day
function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good Morning";
  if (hour < 17) return "Good Afternoon";
  return "Good Evening";
}

function getDateString() {
  return new Date().toLocaleDateString("en-IN", { weekday: "long", year: "numeric", month: "long", day: "numeric" });
}

export default function Dashboard() {
  const { user, loading, logout } = useAuth();
  const router = useRouter();
  const [activeTab, setActiveTab] = useState("overview");
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showAddAccountModal, setShowAddAccountModal] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [isAddingInline, setIsAddingInline] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedMonth, setSelectedMonth] = useState("all");
  const [selectedAccount, setSelectedAccount] = useState("all");
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  const [viewingAccount, setViewingAccount] = useState<Account | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [categories, setCategories] = useState<string[]>(CATEGORIES);
  const [showAddCategoryModal, setShowAddCategoryModal] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [savingCategory, setSavingCategory] = useState(false);
  const [categoryError, setCategoryError] = useState("");
  const [isMobile, setIsMobile] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth <= 768);
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  const descriptionSuggestions = useMemo(() => {
    const descs = new Set<string>();
    transactions.forEach(t => {
      if (t.description && t.description.trim()) descs.add(t.description.trim());
    });
    return Array.from(descs).sort();
  }, [transactions]);

  useEffect(() => {
    if (!loading && !user) {
      router.push("/");
    }
  }, [user, loading, router]);

  // Subscribe to real-time transactions, accounts & categories
  useEffect(() => {
    if (!user) return;
    const unsubTxns = subscribeToTransactions(user.uid, (txns) => {
      setTransactions(txns);
    });
    const unsubAccs = subscribeToAccounts(user.uid, (accs) => {
      setAccounts(accs);
    });
    const unsubCats = subscribeToCategories(user.uid, (cats) => {
      setCategories(cats);
    });
    return () => {
      unsubTxns();
      unsubAccs();
      unsubCats();
    };
  }, [user]);


  const handleAddCategorySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCategoryName.trim() || !user) return;
    setCategoryError("");
    setSavingCategory(true);
    try {
      if (categories.some(c => c.toLowerCase() === newCategoryName.trim().toLowerCase())) {
        throw new Error("Category already exists.");
      }
      await addCustomCategory(user.uid, newCategoryName.trim());
      setNewCategoryName("");
      setShowAddCategoryModal(false);
    } catch (err: any) {
      setCategoryError(err.message || "Failed to add category");
    } finally {
      setSavingCategory(false);
    }
  };

  // Load display name from profile
  useEffect(() => {
    if (!user) return;
    import("@/lib/firebase").then(({ db }) => {
      import("firebase/firestore").then(({ doc, getDoc }) => {
        getDoc(doc(db, "users", user.uid)).then((snap) => {
          if (snap.exists()) {
            const data = snap.data();
            setDisplayName(data.displayName || data.username || user.email?.split("@")[0] || "User");
          } else {
            setDisplayName(user.email?.split("@")[0] || "User");
          }
        });
      });
    });
  }, [user]);

  // Data Migration: Link legacy 'account' (name) to 'accountId' (id)
  useEffect(() => {
    if (!user || transactions.length === 0 || accounts.length === 0) return;
    
    const migrate = async () => {
      const legacyTxns = transactions.filter(t => !(t as any).accountId && (t as any).account);
      if (legacyTxns.length === 0) return;

      console.log(`Migrating ${legacyTxns.length} transactions in batches...`);
      
      const updates = [];
      for (const t of legacyTxns) {
        const accountName = (t as any).account;
        const matchingAccount = accounts.find(a => a.name === accountName);
        if (matchingAccount && matchingAccount.id) {
          updates.push({ id: t.id!, accountId: matchingAccount.id });
        }
      }

      if (updates.length > 0) {
        try {
          // Process in chunks of 500 (Firestore batch limit)
          for (let i = 0; i < updates.length; i += 500) {
            const chunk = updates.slice(i, i + 500);
            await migrateTransactionsBatch(chunk);
          }
          console.log(`Successfully migrated ${updates.length} transactions.`);
        } catch (err) {
          console.error("Migration failed:", err);
        }
      }
    };

    migrate();
  }, [user, transactions.length, accounts.length]);

  // Global Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ctrl + Shift + A -> Add Account
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setShowAddAccountModal(true);
      }
      // Ctrl + T -> Add Transaction (Inline)
      if (e.ctrlKey && !e.shiftKey && e.key.toLowerCase() === 't') {
        e.preventDefault();
        setActiveTab("transactions");
        setIsAddingInline(true);
      }
      // Ctrl + Shift + S -> Focus Search
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
      // Ctrl + Shift + B -> Overview Tab
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setActiveTab("overview");
      }
      // Ctrl + Shift + D -> Transactions Tab
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        setActiveTab("transactions");
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Computed data
  const sortedTransactions = useMemo(() => {
    return [...transactions].sort((a, b) => {
      if (a.date !== b.date) return (b.date || "").localeCompare(a.date || "");
      const idxA = a.orderIndex ?? 0;
      const idxB = b.orderIndex ?? 0;
      if (idxA !== idxB) return idxB - idxA;
      const timeA = getTxTime(a);
      const timeB = getTxTime(b);
      if (timeA !== timeB) return timeB - timeA;
      return (b.id || "").localeCompare(a.id || "");
    });
  }, [transactions]);

  const filteredTransactions = useMemo(() => {
    return sortedTransactions.filter((t) => {
      const desc = (t.description || "").toLowerCase();
      const cat = (t.category || "").toLowerCase();
      const query = searchQuery.toLowerCase();
      
      const matchesSearch = desc.includes(query) || cat.includes(query);
      const matchesMonth = selectedMonth === "all" || t.month === selectedMonth;
      const matchesAccount = selectedAccount === "all" || t.accountId === selectedAccount;
      return matchesSearch && matchesMonth && matchesAccount;
    });
  }, [sortedTransactions, searchQuery, selectedMonth, selectedAccount]);

  const { totalIncome, totalExpense, netBalance, openingBalance } = useMemo(() => {
    // Stats exclude internal transfers to show real earnings/spending
    const income = filteredTransactions
      .filter((t) => t.type === "credit")
      .reduce((sum, t) => sum + t.amount, 0);
    const expense = filteredTransactions
      .filter((t) => t.type === "debit")
      .reduce((sum, t) => sum + t.amount, 0);
    
    // Net balance must include everything (including transfers) for bank accuracy
    const netFlow = filteredTransactions.reduce((sum, t) => sum + (t.type === "credit" ? t.amount : -t.amount), 0);
    
    // Add opening balances of selected accounts
    const openingBal = accounts
      .filter(acc => selectedAccount === "all" || acc.id === selectedAccount)
      .reduce((sum, acc) => sum + (acc.openingBalance || 0), 0);

    return {
      totalIncome: openingBal + income,
      totalExpense: expense,
      netBalance: openingBal + netFlow,
      openingBalance: openingBal
    };
  }, [filteredTransactions, accounts, selectedAccount]);

  // Comprehensive category list: standard CATEGORIES + custom categories from Firestore + existing transaction categories
  const allAvailableCategories = useMemo(() => {
    const catSet = new Set<string>();

    // 1. Standard default categories (excluding "Other")
    CATEGORIES.filter(c => c.toLowerCase() !== "other").forEach(c => catSet.add(c));

    // 2. Custom categories from Firestore
    categories.filter(c => c.toLowerCase() !== "other").forEach(c => catSet.add(c));

    // 3. Existing categories in transactions
    transactions.forEach(t => {
      const c = t.category?.trim();
      if (c && c.toLowerCase() !== "other") {
        catSet.add(c);
      }
    });

    const sorted = Array.from(catSet).sort((a, b) => a.localeCompare(b));
    return [...sorted, "Other"];
  }, [categories, transactions]);

  const categoryData = useMemo(() => getCategoryTotals(filteredTransactions), [filteredTransactions]);
  const monthlyData = useMemo(() => getMonthlyTotals(sortedTransactions), [sortedTransactions]);
  const availableMonths = useMemo(() => getAvailableMonths(sortedTransactions), [sortedTransactions]);

  // Calculate current month spending per account for budgeting
  const currentMonthSpending = useMemo(() => {
    const now = new Date();
    const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const monthlyAccSpending: Record<string, number> = {};
    
    transactions.forEach(t => {
      if (t.month === currentMonthKey && t.type === "debit") {
        monthlyAccSpending[t.accountId] = (monthlyAccSpending[t.accountId] || 0) + t.amount;
      }
    });
    return monthlyAccSpending;
  }, [transactions]);

  // Global Budget Alerts for notifications
  const budgetAlerts = useMemo(() => {
    return (accounts || []).filter(acc => acc.limit && acc.limit > 0).map(acc => {
      const spending = currentMonthSpending[acc.id!] || 0;
      const ratio = spending / acc.limit!;
      if (ratio >= 1) return { acc, type: "exceeded", ratio, spending };
      if (ratio >= 0.85) return { acc, type: "near", ratio, spending };
      return null;
    }).filter(Boolean) as any[];
  }, [accounts, currentMonthSpending]);

  if (loading || !user) {
    return (
      <div className="flex-center" style={{ minHeight: "100vh" }}>
        <div 
          style={{ 
            width: "40px", 
            height: "40px", 
            border: "4px solid var(--border-dim)", 
            borderTopColor: "var(--primary)", 
            borderRadius: "50%",
            animation: "spin 1s linear infinite"
          }} 
        />
      </div>
    );
  }

  const handleDelete = async (id: string) => {
    if (confirm("Delete this transaction?")) {
      await deleteTransaction(id);
    }
  };

  const handleEdit = (tx: Transaction) => {
    setEditingTransaction(tx);
  };

  // ---- Render Tabs ----
  const renderContent = () => {
    switch (activeTab) {
      case "overview":
        return <OverviewTab
          user={user}
          totalIncome={totalIncome}
          totalExpense={totalExpense}
          netBalance={netBalance}
          openingBalance={openingBalance}
          categoryData={categoryData}
          monthlyData={monthlyData}
          recentTransactions={(sortedTransactions || []).slice(0, 8)}
          allTransactions={sortedTransactions}
          accounts={accounts}
          onDelete={handleDelete}
          onEdit={handleEdit}
          onAddTransaction={() => {
            setEditingTransaction(null);
            setShowAddModal(true);
          }}
          onAccountClick={(accId: string) => {
            setSelectedAccount(accId);
          }}
          onEditAccount={(acc: Account) => {
            setEditingAccount(acc);
            setShowAddAccountModal(true);
          }}
          onViewAll={() => setActiveTab("transactions")}
          filteredTransactions={filteredTransactions}
          currentMonthSpending={currentMonthSpending}
          budgetAlerts={budgetAlerts}
          categories={allAvailableCategories}
          onAddCategory={() => setShowAddCategoryModal(true)}
        />;
      case "transactions":
        return <TransactionsTab
          transactions={filteredTransactions}
          allTransactions={sortedTransactions}
          accounts={accounts}
          userId={user.uid}
          categories={allAvailableCategories}
          onDelete={handleDelete}
          onEdit={handleEdit}
          isAddingInline={isAddingInline}
          setIsAddingInline={setIsAddingInline}
          editingTransaction={editingTransaction}
          setEditingTransaction={setEditingTransaction}
          isMobile={isMobile}
          onOpenAddModal={() => { setEditingTransaction(null); setShowAddModal(true); }}
        />;
      case "accounts":
        return (
          <AccountsPageTab 
            accounts={accounts} 
            transactions={transactions} 
            onViewAccount={(acc: Account) => setViewingAccount(acc)}
          />
        );
      default:
        return null;
    }
  };

  const sidebarItems = [
    { id: "overview", icon: <LayoutDashboard size={20} />, label: "Overview" },
    { id: "transactions", icon: <History size={20} />, label: "Transactions" },
    { id: "accounts", icon: <Wallet size={20} />, label: "Accounts" },
  ];

  return (
    <div className="dashboard-shell" style={{ display: "flex", height: "calc(100vh - 32px)", background: "var(--bg-dark)", padding: "12px", gap: "12px", boxSizing: "border-box" }}>
      
      {/* ===== SIDEBAR ===== */}
      <div className="sidebar no-drag">
        {/* Logo */}
        <div className="sidebar-logo" style={{ marginBottom: "24px", paddingTop: "14px", textAlign: "center", lineHeight: 1.2, fontWeight: 800 }}>
          <div style={{ color: "white", fontSize: "1rem" }}>MYou</div>
          <div style={{ color: "var(--primary)", fontSize: "1rem" }}>Prime</div>
        </div>

        {/* Nav Icons */}
        {sidebarItems.map((item) => (
          <button
            key={item.id}
            className={`sidebar-icon ${activeTab === item.id ? "active" : ""}`}
            onClick={() => {
              setActiveTab(item.id);
              // Reset global filters when switching to tabs that have their own filtering
              if (item.id === "transactions" || item.id === "accounts") {
                setSelectedAccount("all");
                setSelectedMonth("all");
                setSearchQuery("");
              }
            }}
            data-tooltip={item.label}
          >
            {item.icon}
          </button>
        ))}

        {/* Bottom profile / logout */}
        <div className="sidebar-footer" style={{ marginTop: "auto", display: "flex", flexDirection: "column", gap: "8px", width: "100%", alignItems: "center" }}>
          <button
            className="sidebar-icon"
            onClick={() => router.push("/profile")}
            data-tooltip="Profile Settings"
          >
            <UserIcon size={20} />
          </button>
          <button
            className="sidebar-icon"
            onClick={logout}
            data-tooltip="Log Out"
            style={{ color: "var(--accent)" }}
          >
            <LogOut size={20} />
          </button>
        </div>
      </div>

      {/* ===== MAIN CONTENT AREA ===== */}
      <main className="no-drag" style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, overflow: "hidden" }}>
        
        {/* Top Header Bar */}
        <div className="dashboard-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "1rem 2rem 0.5rem 2rem", background: "var(--bg-dark)" }}>
          <div>
            <h1 style={{ fontSize: "1.35rem", fontWeight: "800", color: "white", letterSpacing: "-0.02em" }}>
              {getGreeting()}, {displayName || user.displayName || user.email?.split("@")[0] || "User"}
            </h1>
            <p style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginTop: "2px" }}>
              {getDateString()}
            </p>
          </div>

          {activeTab !== "transactions" && activeTab !== "accounts" && (
          <div className="dashboard-header-controls" style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            {/* Filter by Month */}
            <div style={{ position: "relative" }}>
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                style={{ padding: "8px 28px 8px 12px", border: "1px solid var(--border-dim)", fontSize: "0.75rem", color: "white", background: "rgba(255,255,255,0.03)", borderRadius: "10px", appearance: "none", cursor: "pointer" }}
              >
                <option value="all" style={{ background: "#1a1a2e" }}>All Time</option>
                {availableMonths.map((m) => {
                  const [y, mo] = m.split("-");
                  const dateObj = new Date(parseInt(y), parseInt(mo) - 1, 1);
                  const label = dateObj.toLocaleDateString("en-US", { month: "short", year: "numeric" });
                  return (
                    <option key={m} value={m} style={{ background: "#1a1a2e" }}>
                      {label}
                    </option>
                  );
                })}
              </select>
              <ChevronDown size={12} style={{ position: "absolute", right: "8px", top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)", pointerEvents: "none" }} />
            </div>

            {/* Filter by Account */}
            <div style={{ position: "relative" }}>
              <select
                value={selectedAccount}
                onChange={(e) => setSelectedAccount(e.target.value)}
                style={{ padding: "8px 28px 8px 12px", border: "1px solid var(--border-dim)", fontSize: "0.75rem", color: "white", background: "rgba(255,255,255,0.03)", borderRadius: "10px", appearance: "none", cursor: "pointer" }}
              >
                <option value="all" style={{ background: "#1a1a2e" }}>All Accounts</option>
                {accounts.map((acc) => (
                  <option key={acc.id || acc.name} value={acc.id} style={{ background: "#1a1a2e" }}>{acc.name}</option>
                ))}
              </select>
              <ChevronDown size={12} style={{ position: "absolute", right: "8px", top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)", pointerEvents: "none" }} />
            </div>

            {/* Search */}
            <div style={{ position: "relative" }}>
              <Search size={14} style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }} />
              <input
                ref={searchInputRef}
                type="text"
                placeholder="Global Search..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{ padding: "8px 10px 8px 32px", width: "180px", border: "1px solid var(--border-dim)", fontSize: "0.75rem", color: "white", borderRadius: "20px", background: "rgba(255,255,255,0.03)", outline: "none" }}
              />
            </div>

            {/* Add Button */}
            <button 
              className="btn-primary" 
              style={{ padding: "8px 16px", fontSize: "0.8rem", borderRadius: "10px" }} 
              onClick={() => setShowAddAccountModal(true)}
            >
              <Plus size={14} /> Add
            </button>
          </div>
          )}
        </div>

        {/* Scrollable Content */}
        <div className="dashboard-scroll" style={{ flex: 1, overflowY: "auto", padding: "1.5rem 2rem" }}>
            {/* Notification Banner Stage */}
            {budgetAlerts.length > 0 && (
              <div className="animate-in" style={{ marginBottom: "1.5rem", display: "flex", flexDirection: "column", gap: "10px" }}>
                {budgetAlerts.map((alert: any) => (
                  <div 
                    key={alert.acc.id} 
                    className="glass-card" 
                    style={{ 
                      padding: "0.8rem 1.2rem", 
                      borderLeft: `4px solid ${alert.type === "exceeded" ? "var(--accent)" : "#f59e0b"}`,
                      display: "flex",
                      alignItems: "center",
                      gap: "12px",
                      background: alert.type === "exceeded" ? "rgba(244, 63, 94, 0.1)" : "rgba(245, 158, 11, 0.1)"
                    }}
                  >
                    <AlertTriangle size={18} color={alert.type === "exceeded" ? "var(--accent)" : "#f59e0b"} />
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: "0.8rem", fontWeight: "700", color: "white" }}>
                        {alert.type === "exceeded" ? "Budget Limit Exceeded!" : "Budget Warning!"}
                      </div>
                      <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginTop: "2px" }}>
                        {alert.acc.name} spending ({formatCurrency(alert.spent)}) {alert.type === "exceeded" ? "has exceeded" : "is approaching"} limit of {formatCurrency(alert.limit)}.
                      </div>
                    </div>
                    <button 
                      onClick={() => { setEditingAccount(alert.acc); setShowAddAccountModal(true); }}
                      style={{ background: "rgba(255,255,255,0.05)", border: "1px solid var(--border-dim)", color: "white", padding: "4px 10px", borderRadius: "6px", fontSize: "0.7rem", cursor: "pointer" }}
                    >
                      Adjust Limit
                    </button>
                  </div>
                ))}
              </div>
            )}

            {renderContent()}
        </div>
      </main>

      {/* Add Transaction Modal */}
      <AddTransactionModal
        isOpen={showAddModal}
        onClose={() => { setShowAddModal(false); setTimeout(() => setEditingTransaction(null), 200); }}
        userId={user.uid}
        accounts={accounts}
        editingTransaction={editingTransaction}
        suggestions={descriptionSuggestions}
        categories={allAvailableCategories}
      />

      {/* Add Category Modal */}
      {showAddCategoryModal && (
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
          onClick={() => setShowAddCategoryModal(false)}
        >
          <div
            className="glass-card"
            style={{ width: "100%", maxWidth: "400px", padding: "2rem", borderRadius: "20px", animation: "slideUp 0.2s ease" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.25rem" }}>
              <h2 style={{ fontSize: "1.15rem", fontWeight: "800", color: "white" }}>Add Custom Category</h2>
              <button onClick={() => setShowAddCategoryModal(false)} style={{ background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer" }}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleAddCategorySubmit} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
              {categoryError && (
                <div style={{ padding: "10px", borderRadius: "8px", background: "rgba(244, 63, 94, 0.1)", border: "1px solid rgba(244, 63, 94, 0.2)", color: "var(--accent)", fontSize: "0.8rem" }}>
                  {categoryError}
                </div>
              )}

              <div>
                <label style={{ fontSize: "0.75rem", fontWeight: "600", color: "var(--text-secondary)", marginBottom: "6px", display: "block" }}>Category Name</label>
                <div style={{ position: "relative" }}>
                  <Tag size={16} style={{ position: "absolute", left: "12px", top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)", zIndex: 1 }} />
                  <input
                    type="text"
                    required
                    placeholder="e.g. Subscriptions, Pet Care, Hobbies"
                    value={newCategoryName}
                    onChange={(e) => setNewCategoryName(e.target.value)}
                    style={{
                      width: "100%",
                      padding: "11px 12px 11px 38px",
                      borderRadius: "10px",
                      background: "rgba(255,255,255,0.05)",
                      border: "1px solid var(--border-dim)",
                      color: "white",
                      fontSize: "0.875rem",
                      outline: "none",
                    }}
                  />
                </div>
              </div>

              <button type="submit" disabled={savingCategory} className="btn-primary" style={{ marginTop: "0.5rem", padding: "12px", borderRadius: "10px" }}>
                {savingCategory ? "Saving..." : "Add Category"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Add Account Modal */}
      <AddAccountModal
        isOpen={showAddAccountModal}
        onClose={() => {
          setShowAddAccountModal(false);
          setTimeout(() => setEditingAccount(null), 200);
        }}
        userId={user.uid}
        editingAccount={editingAccount}
      />

      {/* Account Detail Modal */}
      <AccountDetailModal
        isOpen={!!viewingAccount}
        onClose={() => setViewingAccount(null)}
        account={viewingAccount}
        transactions={transactions}
        onManage={(acc) => {
          setViewingAccount(null);
          setEditingAccount(acc);
          setShowAddAccountModal(true);
        }}
      />
    </div>
  );
}

// ===== BUDGET OVERVIEW COMPONENT =====
function BudgetOverview({ accounts, currentMonthSpending }: { accounts: Account[], currentMonthSpending: Record<string, number> }) {
  const budgetedAccounts = accounts.filter(acc => acc.limit && acc.limit > 0);

  if (budgetedAccounts.length === 0) return null;

  return (
    <div className="glass-card" style={{ padding: "1.5rem", height: "100%", display: "flex", flexDirection: "column" }}>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "1.25rem" }}>
        <h3 style={{ fontSize: "0.95rem", fontWeight: "600", color: "white", display: "flex", alignItems: "center", gap: "8px" }}>
          <Target size={16} color="var(--primary)" /> Monthly Budgets
        </h3>
        <span style={{ color: "var(--text-muted)", fontSize: "0.75rem" }}>Current Month</span>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "16px", flex: 1, overflowY: "auto", maxHeight: "200px", paddingRight: "4px" }}>
        {budgetedAccounts.map(acc => {
          const spending = currentMonthSpending[acc.id!] || 0;
          const limit = acc.limit || 0;
          const percent = Math.min((spending / limit) * 100, 100);
          const isOver = spending > limit;
          const isWarning = spending > limit * 0.85;

          return (
            <div key={acc.id} style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ fontSize: "0.8rem", fontWeight: "600", color: "rgba(255,255,255,0.9)" }}>{acc.name}</span>
                <span style={{ fontSize: "0.75rem", color: isOver ? "var(--accent)" : isWarning ? "#f59e0b" : "var(--text-muted)" }}>
                  {formatCurrency(spending)} / {formatCurrency(limit)}
                </span>
              </div>
              <div style={{ height: "6px", width: "100%", background: "rgba(255,255,255,0.05)", borderRadius: "3px", overflow: "hidden" }}>
                <div 
                  style={{ 
                    height: "100%", 
                    width: `${percent}%`, 
                    background: isOver ? "var(--accent)" : isWarning ? "#f59e0b" : acc.color || "var(--primary)",
                    borderRadius: "3px",
                    transition: "width 0.5s ease"
                  }} 
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ===== OVERVIEW TAB (BENTO GRID) =====
function OverviewTab({ user, totalIncome, totalExpense, netBalance, openingBalance, categoryData, monthlyData, recentTransactions, allTransactions, accounts, onDelete, onEdit, onAccountClick, onViewAll, onAddTransaction, onEditAccount, filteredTransactions, currentMonthSpending, budgetAlerts, categories = CATEGORIES, onAddCategory }: any) {
  const txnCount = filteredTransactions?.length || allTransactions?.length || 0;
  const [categoryViewMode, setCategoryViewMode] = useState<"chart" | "table">("chart");

  const allCategoryDetails = useMemo(() => {
    const totalsMap: Record<string, { total: number; count: number }> = {};
    (filteredTransactions || []).filter((t: Transaction) => t.type === "debit").forEach((t: Transaction) => {
      const cat = t.category || "Other";
      if (!totalsMap[cat]) totalsMap[cat] = { total: 0, count: 0 };
      totalsMap[cat].total += Math.abs(t.amount);
      totalsMap[cat].count += 1;
    });

    const list = (categories || []).map((catName: string) => ({
      name: catName,
      total: totalsMap[catName]?.total || 0,
      count: totalsMap[catName]?.count || 0,
    }));

    return list.sort((a: any, b: any) => b.total - a.total || a.name.localeCompare(b.name));
  }, [categories, filteredTransactions]);

  // Generate individual trends for each Hero Card
  const { balanceTrend, incomeTrend, expenseTrend } = useMemo(() => {
    if (!allTransactions || allTransactions.length === 0) {
      const empty = [{ value: 0, label: "" }];
      return { balanceTrend: empty, incomeTrend: empty, expenseTrend: empty };
    }
    
    // 1. Group flows by date
    const dayFlows: Record<string, { balance: number, income: number, expense: number }> = {};
    allTransactions.forEach((t: any) => {
      const d = t.date;
      if (!dayFlows[d]) dayFlows[d] = { balance: 0, income: 0, expense: 0 };
      
      const val = t.type === "credit" ? t.amount : -t.amount;
      dayFlows[d].balance += val;
      if (t.type === "credit") dayFlows[d].income += t.amount;
      else dayFlows[d].expense += t.amount;
    });

    const sortedDates = Object.keys(dayFlows).sort();
    const openingBal = accounts.reduce((sum: number, acc: any) => sum + (acc.openingBalance || 0), 0);
    
    let curBal = openingBal;
    let curInc = openingBal;
    let curExp = 0;
    
    const bPoints: any[] = [];
    const iPoints: any[] = [];
    const ePoints: any[] = [];

    sortedDates.forEach(date => {
      curBal += dayFlows[date].balance;
      curInc += dayFlows[date].income;
      curExp += dayFlows[date].expense;
      
      const dt = new Date(date);
      const label = `${dt.toLocaleString("default", { month: "short" })} '${dt.getFullYear().toString().slice(-2)}`;
      
      bPoints.push({ value: curBal, label, date });
      iPoints.push({ value: curInc, label, date });
      ePoints.push({ value: curExp, label, date });
    });

    // 2. Decimate logic for cleaner UI
    const decimate = (pts: any[]) => {
      if (pts.length > 60) {
        const factor = Math.ceil(pts.length / 60);
        return pts.filter((_, i) => i % factor === 0 || i === pts.length - 1);
      }
      return pts;
    };

    return { 
      balanceTrend: decimate(bPoints), 
      incomeTrend: decimate(iPoints), 
      expenseTrend: decimate(ePoints) 
    };
  }, [allTransactions, accounts]);

  const recentTxs = useMemo(() => allTransactions.slice(0, 5), [allTransactions]);

  return (
    <div className="bento-grid animate-in">
      
      {/* === HERO BALANCE CARD === */}
      <div className="bento-hero">
        <div className="hero-card" style={{ padding: "1.5rem 2rem", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", position: "relative" }}>
          
          <div style={{ zIndex: 1, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <p style={{ fontSize: "0.85rem", color: "rgba(255,255,255,0.8)", fontWeight: "500", textTransform: "uppercase", letterSpacing: "0.5px" }}>Total Balance:</p>
            <span style={{ fontSize: "0.65rem", fontWeight: "600", padding: "4px 10px", borderRadius: "12px", background: "rgba(255,255,255,0.15)", color: "white" }}>Sparkline ~</span>
          </div>

          <div style={{ zIndex: 1, marginTop: "8px" }}>
            <h2 style={{ fontSize: "2.5rem", fontWeight: "800", lineHeight: 1.1, textShadow: "0 2px 10px rgba(0,0,0,0.2)" }}>
              {formatCurrency(netBalance)}
            </h2>
          </div>

          {/* Sparkline & XAxis */}
          <div style={{ position: "relative", zIndex: 1, height: "100px", marginTop: "1rem" }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={balanceTrend}>
                <Line type="monotone" dataKey="value" stroke="#ffffff" strokeWidth={3} dot={false} isAnimationActive={true} />
                <XAxis 
                  dataKey="label" 
                  axisLine={false} 
                  tickLine={false} 
                  tick={{fill: "rgba(255,255,255,0.6)", fontSize: 9}} 
                  tickMargin={10}
                  interval="preserveStartEnd"
                  minTickGap={30}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* === INCOME === */}
      <div className="bento-income">
        <div className="stat-chip income" style={{ height: "100%", display: "flex", flexDirection: "column", position: "relative", overflow: "hidden", border: "2px solid rgba(16, 185, 129, 0.2)", background: "#0a0a0c" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", zIndex: 1 }}>
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              <div style={{ width: "24px", height: "24px", borderRadius: "8px", background: "rgba(16, 185, 129, 0.15)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <Wallet size={12} color="#10b981" />
              </div>
              <p style={{ fontSize: "0.8rem", color: "var(--text-muted)", fontWeight: "500" }}>Income</p>
            </div>
            <div style={{ padding: "4px", borderRadius: "50%", background: "rgba(16, 185, 129, 0.15)" }}>
              <ArrowUp size={12} color="#10b981" />
            </div>
          </div>
          <h3 style={{ fontSize: "1.5rem", fontWeight: "800", color: "white", marginTop: "8px", zIndex: 1 }}>{formatCurrency(totalIncome)}</h3>

          {/* Mini line */}
          <div style={{ position: "absolute", bottom: -5, left: -5, right: -5, height: "60%" }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={incomeTrend}>
                <Line type="monotone" dataKey="value" stroke="#10b981" strokeWidth={2} dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* === EXPENSE === */}
      <div className="bento-expense">
        <div className="stat-chip expense" style={{ height: "100%", display: "flex", flexDirection: "column", position: "relative", overflow: "hidden", border: "2px solid rgba(244, 63, 94, 0.2)", background: "#0a0a0c" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", zIndex: 1 }}>
            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              <div style={{ width: "24px", height: "24px", borderRadius: "8px", background: "rgba(244, 63, 94, 0.15)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <CreditCard size={12} color="var(--accent)" />
              </div>
              <p style={{ fontSize: "0.8rem", color: "var(--text-muted)", fontWeight: "500" }}>Expense</p>
            </div>
            <div style={{ padding: "4px", borderRadius: "50%", background: "rgba(244, 63, 94, 0.15)" }}>
              <ArrowDown size={12} color="var(--accent)" />
            </div>
          </div>
          <h3 style={{ fontSize: "1.5rem", fontWeight: "800", color: "white", marginTop: "8px", zIndex: 1 }}>{formatCurrency(totalExpense)}</h3>

          {/* Mini line */}
          <div style={{ position: "absolute", bottom: -5, left: -5, right: -5, height: "60%" }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={expenseTrend}>
                <Line type="monotone" dataKey="value" stroke="#f43f5e" strokeWidth={2} dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* === MONTHLY CHART === */}
      <div className="bento-chart">
        <div className="glass-card" style={{ padding: "1.5rem", height: "100%" }}>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "1.25rem" }}>
            <h3 style={{ fontSize: "0.95rem", fontWeight: "600", color: "white" }}>Monthly Overview</h3>
            <span style={{ color: "var(--text-muted)" }}>•••</span>
          </div>
          {monthlyData.length > 0 ? (
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={monthlyData} barGap={4}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.05)" />
                <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: "#64748b", fontSize: 10 }} tickMargin={10} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: "#64748b", fontSize: 10 }} tickMargin={10} width={30} />
                <Tooltip cursor={{ fill: "rgba(255,255,255,0.02)" }} contentStyle={{ background: "#1a1a2e", border: "1px solid rgba(255,255,255,0.1)", borderRadius: "10px", color: "#fff", fontSize: "0.8rem" }} />
                <Bar dataKey="income" fill="#10b981" radius={[2, 2, 0, 0]} name="Income" maxBarSize={12} />
                <Bar dataKey="expense" fill="#f43f5e" radius={[2, 2, 0, 0]} name="Expense" maxBarSize={12} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <p style={{ color: "var(--text-muted)", textAlign: "center", padding: "3rem 0" }}>No data yet</p>
          )}
        </div>
      </div>

      {/* === SPENDING BY CATEGORY === */}
      <div className="bento-pie">
        <div className="glass-card" style={{ padding: "1.5rem", height: "100%", display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem" }}>
            <h3 style={{ fontSize: "0.95rem", fontWeight: "600", color: "white" }}>Spending by Category</h3>
            <button
              onClick={onAddCategory}
              style={{
                background: "rgba(99, 102, 241, 0.15)",
                border: "1px solid var(--primary)",
                color: "var(--primary)",
                borderRadius: "8px",
                padding: "4px 10px",
                fontSize: "0.75rem",
                fontWeight: "600",
                display: "flex",
                alignItems: "center",
                gap: "4px",
                cursor: "pointer",
                transition: "all 0.2s ease"
              }}
            >
              <Plus size={14} /> Add Category
            </button>
          </div>

          {/* View Mode Toggle: Pie Chart vs Category Table */}
          <div style={{ display: "flex", gap: "4px", background: "rgba(255,255,255,0.05)", borderRadius: "8px", padding: "3px", marginBottom: "0.75rem" }}>
            <button
              onClick={() => setCategoryViewMode("chart")}
              style={{
                flex: 1,
                padding: "4px",
                fontSize: "0.72rem",
                borderRadius: "6px",
                border: "none",
                background: categoryViewMode === "chart" ? "var(--primary)" : "transparent",
                color: categoryViewMode === "chart" ? "white" : "var(--text-muted)",
                cursor: "pointer",
                fontWeight: "600",
              }}
            >
              Chart View
            </button>
            <button
              onClick={() => setCategoryViewMode("table")}
              style={{
                flex: 1,
                padding: "4px",
                fontSize: "0.72rem",
                borderRadius: "6px",
                border: "none",
                background: categoryViewMode === "table" ? "var(--primary)" : "transparent",
                color: categoryViewMode === "table" ? "white" : "var(--text-muted)",
                cursor: "pointer",
                fontWeight: "600",
              }}
            >
              Category Table ({categories.length})
            </button>
          </div>

          {categoryViewMode === "chart" ? (
            categoryData.length > 0 ? (
              <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", minHeight: "180px" }}>
                <ResponsiveContainer width="100%" height={180}>
                  <PieChart>
                    <Pie data={categoryData} dataKey="total" nameKey="category" cx="50%" cy="50%" outerRadius={70} innerRadius={45} paddingAngle={4}>
                      {categoryData.map((_: any, i: number) => (
                        <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} stroke="none" />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={{ background: "#1a1a2e", border: "1px solid rgba(255,255,255,0.1)", borderRadius: "8px", color: "#fff", fontSize: "0.8rem" }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p style={{ color: "var(--text-muted)", textAlign: "center", padding: "2rem 0" }}>No data yet</p>
            )
          ) : (
            /* Category Table View */
            <div style={{ flex: 1, overflowY: "auto", maxHeight: "240px", paddingRight: "4px" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.75rem" }}>
                <thead>
                  <tr style={{ borderBottom: "1px solid var(--border-dim)", color: "var(--text-muted)", textAlign: "left" }}>
                    <th style={{ padding: "6px 4px", fontWeight: "600" }}>Category</th>
                    <th style={{ padding: "6px 4px", fontWeight: "600", textAlign: "right" }}>Spent</th>
                  </tr>
                </thead>
                <tbody>
                  {allCategoryDetails.map((cat: any, i: number) => (
                    <tr key={cat.name} style={{ borderBottom: "1px solid rgba(255,255,255,0.03)" }}>
                      <td style={{ padding: "6px 4px", color: "white", display: "flex", alignItems: "center", gap: "6px" }}>
                        <span style={{ width: "8px", height: "8px", borderRadius: "50%", background: PIE_COLORS[i % PIE_COLORS.length], display: "inline-block", flexShrink: 0 }} />
                        <span>{cat.name}</span>
                        {cat.count > 0 && <span style={{ fontSize: "0.65rem", color: "var(--text-muted)" }}>({cat.count})</span>}
                      </td>
                      <td style={{ padding: "6px 4px", textAlign: "right", color: cat.total > 0 ? "white" : "var(--text-muted)", fontWeight: cat.total > 0 ? "600" : "400" }}>
                        {cat.total > 0 ? formatCurrency(cat.total) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* === BUDGET OVERVIEW === */}
      <div className="bento-budgets">
        <BudgetOverview accounts={accounts} currentMonthSpending={currentMonthSpending} />
      </div>

      {/* === ACCOUNTS === */}
      <div className="bento-accounts">
        <AccountsQuickView 
          transactions={allTransactions} 
          accounts={accounts} 
          onAccountClick={onAccountClick} 
          onEditAccount={onEditAccount} 
          userId={user?.uid}
          currentMonthSpending={currentMonthSpending}
        />
      </div>

      {/* === RECENT TRANSACTIONS === */}
      <div className="bento-recent">
        <div className="glass-card" style={{ padding: "1.5rem", height: "100%" }}>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "1.25rem" }}>
            <h3 style={{ fontSize: "0.95rem", fontWeight: "600", color: "white" }}>Recent Activity</h3>
            <span style={{ color: "var(--text-muted)" }}>•••</span>
          </div>
          
          <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            {recentTxs.map((t: Transaction, idx: number) => (
              <div key={t.id || idx} style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                <div style={{ width: "32px", height: "32px", borderRadius: "50%", background: "rgba(255,255,255,0.05)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, color: t.type === 'credit' ? "#10b981" : "var(--accent)" }}>
                  {t.type === 'credit' ? <ArrowUpRight size={14} /> : <ArrowDownLeft size={14} />}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{ fontSize: "0.8rem", fontWeight: "600", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", color: "white" }}>{t.description}</p>
                  <p style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>{t.category}</p>
                </div>
                <div style={{ textAlign: "right" }}>
                  <p style={{ fontSize: "0.8rem", fontWeight: "600", color: t.type === 'credit' ? "#10b981" : "var(--accent)" }}>
                    {t.type === 'credit' ? "" : "- "}{formatCurrency(t.amount)}
                  </p>
                </div>
              </div>
            ))}
            {recentTxs.length === 0 && (
              <p style={{ fontSize: "0.8rem", color: "var(--text-muted)", textAlign: "center" }}>No activity yet</p>
            )}
          </div>
        </div>
      </div>

    </div>
  );
}

// ===== ACCOUNTS QUICK VIEW (Mockup exact) =====
function AccountsQuickView({ transactions, accounts, onAccountClick, onEditAccount, userId, currentMonthSpending }: any) {
  const [seeding, setSeeding] = useState(false);
  
  const COLORS = ["#3b82f6", "#10b981", "#8b5cf6", "#f59e0b"];

  const accountTotals = useMemo(() => {
    return (accounts || []).map((acc: Account) => {
      const accTxns = (transactions || []).filter((t: any) => t.accountId === acc.id || t.account === acc.name);
      
      // Calculate sparkline: cumulative balance over time
      const sortedAccTxns = [...accTxns].sort((a, b) => (a.date || "").localeCompare(b.date || ""));
      let runningBalance = acc.openingBalance || 0;
      let runningIncome = acc.openingBalance || 0;
      const sparkline = sortedAccTxns.map(t => {
        runningBalance += t.type === 'credit' ? t.amount : -t.amount;
        return { 
          balance: runningBalance,
          date: t.date 
        };
      });

      if (sparkline.length === 0) {
        const bal = acc.openingBalance || 0;
        sparkline.push({ balance: bal, date: 'Initial' }, { balance: bal, date: 'Current' });
      } else if (sparkline.length === 1) {
        sparkline.unshift({ balance: acc.openingBalance || 0, date: 'Start' });
      }

      const income = (acc.openingBalance || 0) + accTxns.filter((t: Transaction) => t.type === "credit").reduce((s: number, t: Transaction) => s + t.amount, 0);
      const expense = accTxns.filter((t: Transaction) => t.type === "debit").reduce((s: number, t: Transaction) => s + t.amount, 0);
      return { ...acc, income, expense, balance: runningBalance, sparkline: sparkline.slice(-30) };
    });
  }, [accounts, transactions]);

  if (!accounts || accounts.length === 0) {
    return (
      <div style={{ gridColumn: "1 / -1", padding: "1rem", textAlign: "center", border: "1px dashed var(--border-dim)", borderRadius: "10px" }}>
        <p style={{ color: "var(--text-muted)", fontSize: "0.75rem", marginBottom: "8px" }}>No accounts yet</p>
      </div>
    );
  }

  return (
    <>
      {accountTotals.map((acc: any, idx: number) => {
        const balance = acc.balance;
        const color = COLORS[idx % COLORS.length];
        return (
          <div
            key={acc.id}
            className="account-card-v2"
            onClick={() => onAccountClick(acc.id)}
          >
            <div className="accent-strip" style={{ background: color }} />
            
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "20px" }}>
                <div>
                  <h4 style={{ fontWeight: "600", fontSize: "0.95rem", color: "white" }}>{acc.name}</h4>
                  <p style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>{acc.type === "bank" ? "Bank Account" : "Credit Card"}</p>
                </div>
                <span style={{ color: "var(--text-muted)", fontSize: "16px", cursor: "pointer" }}>⋮</span>
              </div>
              
              <div style={{ marginTop: "30px", position: "relative", zIndex: 1 }}>
                <p style={{ fontSize: "0.7rem", color: "var(--text-muted)", marginBottom: "4px" }}>
                  {(acc.type === "loan" || acc.type === "credit_card") ? "CURRENT DEBT" : "BALANCE"}
                </p>
                <h3 style={{ fontSize: "1.2rem", fontWeight: "700", color: (acc.type === "loan" || acc.type === "credit_card") ? "var(--accent)" : "white" }}>
                  {formatCurrency(balance)}
                </h3>
                
                {acc.limit > 0 && (
                  <div style={{ marginTop: "12px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px" }}>
                      <p style={{ fontSize: "0.6rem", color: "var(--text-muted)", textTransform: "uppercase" }}>Monthly Budget</p>
                      <p style={{ fontSize: "0.6rem", fontWeight: "700", color: (currentMonthSpending[acc.id!] || 0) > acc.limit ? "var(--accent)" : "var(--text-muted)" }}>
                        {Math.round(((currentMonthSpending[acc.id!] || 0) / acc.limit) * 100)}%
                      </p>
                    </div>
                    {/* Progress Bar */}
                    <div style={{ height: "4px", width: "100%", background: "rgba(255,255,255,0.05)", borderRadius: "2px", overflow: "hidden" }}>
                      <div 
                        style={{ 
                          height: "100%", 
                          width: `${Math.min(((currentMonthSpending[acc.id!] || 0) / acc.limit) * 100, 100)}%`, 
                          background: (currentMonthSpending[acc.id!] || 0) > acc.limit ? "var(--accent)" : color,
                          borderRadius: "2px"
                        }} 
                      />
                    </div>
                    {(currentMonthSpending[acc.id!] || 0) > acc.limit && (
                      <p style={{ fontSize: "0.55rem", color: "var(--accent)", marginTop: "4px", fontWeight: "700", display: "flex", alignItems: "center", gap: "4px" }}>
                        <AlertTriangle size={10} /> BUDGET EXCEEDED
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Account Sparkline */}
            <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: "70px", opacity: 0.8, pointerEvents: "all" }}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={acc.sparkline}>
                  <Tooltip 
                    contentStyle={{ background: "#1a1a2e", border: "1px solid rgba(255,255,255,0.1)", borderRadius: "8px", fontSize: "0.7rem" }}
                    itemStyle={{ color: color }}
                    labelStyle={{ display: "none" }}
                    formatter={(value: any) => [formatCurrency(value), "Balance"]}
                  />
                  <Line 
                    type="monotone" 
                    dataKey="balance" 
                    stroke={color} 
                    strokeWidth={2.5} 
                    dot={false} 
                    isAnimationActive={true}
                    animationDuration={1500}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        );
      })}
    </>
  );
}

// ===== TRANSACTIONS TAB =====
function TransactionsTab({ transactions, allTransactions, accounts, userId, onDelete, onEdit, isAddingInline, setIsAddingInline, editingTransaction, setEditingTransaction, categories, isMobile, onOpenAddModal }: any) {
  const [selectedAccountId, setSelectedAccountId] = useState("all");

  const accountFilteredTxns = useMemo(() => {
    if (selectedAccountId === "all") return transactions;
    return transactions.filter((t: Transaction) => t.accountId === selectedAccountId);
  }, [transactions, selectedAccountId]);

  const titleLabel = selectedAccountId === "all"
    ? `All Transactions (${accountFilteredTxns.length})`
    : `${accounts.find((a: Account) => a.id === selectedAccountId)?.name || "Account"} Transactions (${accountFilteredTxns.length})`;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
      {/* Account Filter Buttons */}
      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
        {/* "All" button */}
        <button
          onClick={() => setSelectedAccountId("all")}
          style={{
            padding: "7px 18px",
            borderRadius: "20px",
            fontSize: "0.78rem",
            fontWeight: "700",
            cursor: "pointer",
            transition: "all 0.2s ease",
            border: selectedAccountId === "all" ? "1.5px solid var(--primary)" : "1.5px solid var(--border-dim)",
            background: selectedAccountId === "all" ? "rgba(99, 102, 241, 0.15)" : "rgba(255,255,255,0.03)",
            color: selectedAccountId === "all" ? "var(--primary)" : "var(--text-muted)",
          }}
        >
          All
        </button>
        {(accounts || []).map((acc: Account) => {
          const isActive = selectedAccountId === acc.id;
          const color = acc.color || "var(--primary)";
          return (
            <button
              key={acc.id}
              onClick={() => setSelectedAccountId(isActive ? "all" : acc.id!)}
              style={{
                padding: "7px 18px",
                borderRadius: "20px",
                fontSize: "0.78rem",
                fontWeight: "700",
                cursor: "pointer",
                transition: "all 0.2s ease",
                border: isActive ? `1.5px solid ${color}` : "1.5px solid var(--border-dim)",
                background: isActive ? `${color}20` : "rgba(255,255,255,0.03)",
                color: isActive ? color : "var(--text-muted)",
              }}
            >
              {acc.name}
            </button>
          );
        })}
      </div>

      <TransactionTable 
        title={titleLabel}
        transactions={accountFilteredTxns}
        allTransactions={allTransactions}
        accounts={accounts}
        userId={userId}
        categories={categories}
        onDelete={onDelete} 
        onEdit={onEdit} 
        viewMode={isMobile ? "list" : "table"}
        isAddingInline={isAddingInline}
        setIsAddingInline={setIsAddingInline}
        editingTransaction={editingTransaction}
        setEditingTransaction={setEditingTransaction}
        selectedAccountId={selectedAccountId}
        headerActions={
          <button 
            onClick={() => isMobile ? onOpenAddModal?.() : setIsAddingInline(true)} 
            style={{ background: "rgba(16, 185, 129, 0.1)", border: "1px solid rgba(16, 185, 129, 0.2)", color: "#10b981", padding: "6px 16px", borderRadius: "8px", fontSize: "0.8rem", fontWeight: "600", cursor: "pointer", display: "flex", alignItems: "center", gap: "6px" }}
          >
            <Plus size={14} /> Add Transaction
          </button>
        }
      />
    </div>
  );
}

// ===== ACCOUNTS PAGE TAB (Unified Banks & Cards) =====
function AccountsPageTab({ accounts, transactions, onViewAccount }: { accounts: Account[], transactions: Transaction[], onViewAccount: (acc: Account) => void }) {
  const [viewMode, setViewMode] = useState<"cards" | "limits">("cards");
  const [savingId, setSavingId] = useState<string | null>(null);

  const accountData = useMemo(() => {
    return (accounts || []).map((acc: Account) => {
      const accTxns = (transactions || []).filter((t: any) => t.accountId === acc.id || t.account === acc.name);
      const creditSum = accTxns.filter((t) => t.type === "credit").reduce((s, t) => s + t.amount, 0);
      const expense = accTxns.filter((t) => t.type === "debit").reduce((s, t) => s + t.amount, 0);
      const income = (acc.openingBalance || 0) + creditSum;
      const balance = income - expense;
      
      // Mini sparkline for card background
      const sorted = [...accTxns].sort((a, b) => a.date.localeCompare(b.date));
      let cur = acc.openingBalance || 0;
      let inc = acc.openingBalance || 0;
      const sparkline = sorted.map(t => {
        cur += t.type === 'credit' ? t.amount : -t.amount;
        return { balance: cur };
      }).slice(-20);

      return { ...acc, income, expense, balance, sparkline };
    });
  }, [accounts, transactions]);

  if (accounts.length === 0) {
    return (
      <div className="glass-card" style={{ padding: "4rem", textAlign: "center" }}>
        <Wallet size={48} color="var(--text-muted)" style={{ margin: "0 auto 1rem" }} />
        <h3 style={{ fontSize: "1.2rem", fontWeight: "700" }}>No Accounts Found</h3>
        <p style={{ color: "var(--text-muted)", fontSize: "0.9rem" }}>Add a bank account or credit card to get started.</p>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "2rem" }}>
      {/* Sub Navigation */}
      <div style={{ display: "flex", gap: "20px", borderBottom: "1px solid var(--border-dim)", paddingBottom: "10px" }}>
        <button 
          onClick={() => setViewMode("cards")}
          style={{ 
            background: "none", border: "none", color: viewMode === "cards" ? "white" : "var(--text-muted)", 
            fontWeight: "700", cursor: "pointer", fontSize: "0.9rem", padding: "8px 4px", position: "relative" 
          }}
        >
          View Accounts
          {viewMode === "cards" && <div style={{ position: "absolute", bottom: "-11px", left: 0, right: 0, height: "2px", background: "var(--primary)" }} />}
        </button>
        <button 
          onClick={() => setViewMode("limits")}
          style={{ 
            background: "none", border: "none", color: viewMode === "limits" ? "white" : "var(--text-muted)", 
            fontWeight: "700", cursor: "pointer", fontSize: "0.9rem", padding: "8px 4px", position: "relative" 
          }}
        >
          Manage Limits
          {viewMode === "limits" && <div style={{ position: "absolute", bottom: "-11px", left: 0, right: 0, height: "2px", background: "var(--primary)" }} />}
        </button>
      </div>

      {viewMode === "cards" ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: "1.5rem" }}>
          {accountData.map(acc => (
            <div 
              key={acc.id} 
              className="glass-card account-card-v2" 
              onClick={() => onViewAccount(acc as any)}
              style={{ height: "180px", position: "relative", overflow: "hidden", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "1.5rem" }}
            >
              <div className="accent-strip" style={{ background: acc.color }} />
              
              <div style={{ position: "relative", zIndex: 1 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                  <div>
                    <h4 style={{ fontWeight: "800", fontSize: "1.1rem", marginBottom: "4px" }}>{acc.name}</h4>
                    <p style={{ fontSize: "0.7rem", color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "1px" }}>{acc.type.replace("_", " ")}</p>
                  </div>
                  <div style={{ padding: "8px", borderRadius: "10px", background: "rgba(255,255,255,0.05)" }}>
                    <Wallet size={16} color="var(--text-muted)" />
                  </div>
                </div>
              </div>

              <div style={{ position: "relative", zIndex: 1 }}>
                <p style={{ fontSize: "0.7rem", color: "var(--text-muted)", marginBottom: "4px" }}>BALANCE</p>
                <h3 style={{ fontSize: "1.5rem", fontWeight: "800", color: "white" }}>{formatCurrency(acc.balance)}</h3>
              </div>

              <div style={{ position: "absolute", bottom: -10, left: 0, right: 0, height: "60px", opacity: 0.2 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={acc.sparkline}>
                    <Line type="monotone" dataKey="balance" stroke={acc.color} strokeWidth={3} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="glass-card animate-in" style={{ padding: "2rem" }}>
          <div style={{ marginBottom: "2rem" }}>
            <h3 style={{ fontSize: "1.2rem", fontWeight: "800", marginBottom: "8px" }}>Account Spending Limits</h3>
            <p style={{ color: "var(--text-muted)", fontSize: "0.85rem" }}>Set a monthly budget for each account. We'll notify you if you approach these limits.</p>
          </div>
          
          <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
            {accountData.map(acc => (
              <div key={acc.id} style={{ display: "flex", alignItems: "center", gap: "20px", padding: "1rem", borderRadius: "12px", border: "1px solid var(--border-dim)", background: "rgba(255,255,255,0.02)" }}>
                <div style={{ width: "40px", height: "40px", borderRadius: "12px", background: acc.color + "20", display: "flex", alignItems: "center", justifyContent: "center" }}>
                   <Wallet size={20} color={acc.color} />
                </div>
                <div style={{ flex: 1 }}>
                  <h4 style={{ fontSize: "0.95rem", fontWeight: "700" }}>{acc.name}</h4>
                  <p style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>{acc.type}</p>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  <span style={{ fontSize: "0.85rem", color: "var(--text-muted)" }}>₹</span>
                  <input 
                    type="number"
                    defaultValue={acc.limit || 0}
                    onBlur={async (e) => {
                      const val = parseFloat(e.target.value);
                      if (isNaN(val)) return;
                      setSavingId(acc.id!);
                      await updateAccount(acc.id!, { limit: val });
                      setSavingId(null);
                    }}
                    style={{ 
                      background: "rgba(255,255,255,0.05)", border: "1px solid var(--border-dim)", borderRadius: "8px", 
                      padding: "8px 12px", color: "white", width: "120px", fontSize: "0.9rem", outline: "none"
                    }}
                  />
                  {savingId === acc.id && <div className="spinner-small" />}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}



// ===== SHARED COMPONENTS =====
function TransactionTable({ transactions, allTransactions, onDelete, onEdit, title, headerActions, viewMode = "list", accounts = [], userId, isAddingInline, setIsAddingInline, editingTransaction, setEditingTransaction, selectedAccountId = "all", categories = CATEGORIES }: { transactions: Transaction[]; allTransactions?: Transaction[]; onDelete: (id: string) => void; onEdit: (t: Transaction) => void; title?: string; headerActions?: React.ReactNode; viewMode?: "table" | "list"; accounts?: Account[]; userId?: string; isAddingInline?: boolean; setIsAddingInline?: (v: boolean) => void; editingTransaction?: Transaction | null; setEditingTransaction?: (t: Transaction | null) => void; selectedAccountId?: string; categories?: string[]; }) {
  const [sortConfig, setSortConfig] = useState<{ key: string, direction: "asc" | "desc" }>({ key: "date", direction: "desc" });
  const [filters, setFilters] = useState({ description: "", category: "", account: "", amountMin: "", amountMax: "", dateFrom: "", dateTo: "" });
  const [showFilters, setShowFilters] = useState(false);

  // Compute accumulated/running balance mapped by transaction ID
  const balanceMap = useMemo(() => {
    const map = new Map<string, number>();
    let openingBal = 0;
    if (selectedAccountId === "all") {
      openingBal = (accounts || []).reduce((sum: number, acc: Account) => sum + (acc.openingBalance || 0), 0);
    } else {
      const acc = (accounts || []).find((a: Account) => a.id === selectedAccountId);
      openingBal = acc?.openingBalance || 0;
    }

    const chronological = [...transactions].sort((a, b) => {
      if (a.date !== b.date) return (a.date || "").localeCompare(b.date || "");
      const idxA = a.orderIndex ?? 0;
      const idxB = b.orderIndex ?? 0;
      if (idxA !== idxB) return idxA - idxB;
      const timeA = getTxTime(a);
      const timeB = getTxTime(b);
      if (timeA !== timeB) return timeA - timeB;
      return (a.id || "").localeCompare(b.id || "");
    });

    let running = openingBal;
    chronological.forEach(t => {
      running += t.type === "credit" ? t.amount : -t.amount;
      if (t.id) map.set(t.id, Number(running.toFixed(2)));
    });

    return map;
  }, [transactions, accounts, selectedAccountId]);
  
  // Inline Add State
  const [isSaving, setIsSaving] = useState(false);
  const [newTx, setNewTx] = useState<Omit<Transaction, "id" | "createdAt">>({
    date: new Date().toISOString().split("T")[0],
    description: "",
    category: "Other",
    accountId: accounts.length > 0 ? accounts[0].id! : "",
    amount: 0,
    type: "debit",
    userId: userId || "",
    month: new Date().toISOString().slice(0, 7)
  });

  // Inline Edit State
  const [isEditSaving, setIsEditSaving] = useState(false);
  const [editTx, setEditTx] = useState<Partial<Transaction>>({
    date: "",
    description: "",
    category: "",
    accountId: "",
    amount: 0,
    type: "debit",
  });

  // Inline Custom Category States
  const [customCategoryInline, setCustomCategoryInline] = useState("");
  const [editCustomCategory, setEditCustomCategory] = useState("");

  const categoryList = useMemo(() => {
    const list = categories && categories.length > 0 ? categories : CATEGORIES;
    const withoutOther = list.filter(c => c.toLowerCase() !== "other");
    const unique = Array.from(new Set(withoutOther)).sort((a, b) => a.localeCompare(b));
    return [...unique, "Other"];
  }, [categories]);

  // Map descriptions to previous categories for smart auto-assignment
  const descriptionToCategoryMap = useMemo(() => {
    const map = new Map<string, string>();
    const txSource = allTransactions || transactions;
    txSource.forEach(t => {
      if (t.description && t.category && t.category.toLowerCase() !== "other") {
        map.set(t.description.trim().toLowerCase(), t.category);
      }
    });
    return map;
  }, [allTransactions, transactions]);

  // Quick Category Change State & Handler
  const [quickCategoryTxId, setQuickCategoryTxId] = useState<string | null>(null);
  const [quickSelectedCategory, setQuickSelectedCategory] = useState<string>("");
  const [quickCustomCategory, setQuickCustomCategory] = useState<string>("");

  const handleQuickCategorySave = async (t: Transaction, cat: string, customCat?: string) => {
    if (!t.id) return;
    const finalCat = cat === "Other" ? (customCat || "").trim() : cat;
    if (!finalCat) return;

    try {
      if (cat === "Other" && customCat && customCat.trim() && userId) {
        await addCustomCategory(userId, customCat.trim());
      }
      await updateTransaction(t.id, { category: finalCat });
      setQuickCategoryTxId(null);
      setQuickCustomCategory("");
    } catch (err) {
      console.error("Failed to update transaction category:", err);
    }
  };

  // Sync editTx when editingTransaction changes
  useEffect(() => {
    if (editingTransaction) {
      const isKnown = categoryList.some(c => c.toLowerCase() === (editingTransaction.category || "").toLowerCase()) && editingTransaction.category !== "Other";
      setEditTx({
        date: editingTransaction.date,
        description: editingTransaction.description,
        category: isKnown ? editingTransaction.category : "Other",
        accountId: editingTransaction.accountId,
        amount: editingTransaction.amount,
        type: editingTransaction.type,
      });
      setEditCustomCategory(isKnown ? "" : (editingTransaction.category === "Other" ? "" : editingTransaction.category));
    }
  }, [editingTransaction, categoryList]);

  // Build unique description suggestions from all transactions
  const descriptionSuggestions = useMemo(() => {
    const txSource = allTransactions || transactions;
    const descs = new Set<string>();
    txSource.forEach(t => {
      if (t.description && t.description.trim()) descs.add(t.description.trim());
    });
    return Array.from(descs).sort();
  }, [allTransactions, transactions]);

  const handleSaveInline = async () => {
    if (!newTx.description || newTx.amount <= 0 || !newTx.accountId) return;
    setIsSaving(true);
    try {
      const finalCategory = newTx.category === "Other" ? (customCategoryInline.trim() || "Other") : newTx.category;

      if (newTx.category === "Other" && customCategoryInline.trim() && userId) {
        const trimmed = customCategoryInline.trim();
        try {
          await addCustomCategory(userId, trimmed);
        } catch (e) {
          console.error("Failed to auto-save custom category:", e);
        }
      }

      await addTransaction({
        ...newTx,
        category: finalCategory,
      });
      setIsAddingInline?.(false);
      setNewTx({
        ...newTx,
        description: "",
        amount: 0,
        date: new Date().toISOString().split("T")[0],
      });
      setCustomCategoryInline("");
    } catch (err) {
      console.error("Failed to add transaction:", err);
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveEdit = async () => {
    if (!editingTransaction?.id || !editTx.description || !editTx.amount || editTx.amount <= 0) return;
    setIsEditSaving(true);
    try {
      const finalCategory = editTx.category === "Other" ? (editCustomCategory.trim() || "Other") : editTx.category;

      if (editTx.category === "Other" && editCustomCategory.trim() && userId) {
        const trimmed = editCustomCategory.trim();
        try {
          await addCustomCategory(userId, trimmed);
        } catch (e) {
          console.error("Failed to auto-save custom category:", e);
        }
      }

      const selectedAccount = accounts.find((a: Account) => a.id === editTx.accountId);
      const accountName = selectedAccount?.name || "";
      await updateTransaction(editingTransaction.id, {
        date: editTx.date,
        description: editTx.description,
        amount: editTx.amount,
        type: editTx.type,
        category: finalCategory,
        accountId: editTx.accountId,
        account: accountName,
        month: editTx.date ? editTx.date.slice(0, 7) : editingTransaction.month,
      });
      setEditingTransaction?.(null);
      setEditCustomCategory("");
    } catch (err) {
      console.error("Failed to update transaction:", err);
    } finally {
      setIsEditSaving(false);
    }
  };

  const filtered = transactions.filter((t) => {
    const amt = t.amount;
    const date = t.date || "";
    return (
      (filters.description === "" || t.description.toLowerCase().includes(filters.description.toLowerCase())) &&
      (filters.category === "" || t.category.toLowerCase().includes(filters.category.toLowerCase()) || filters.category === t.category) &&
      (filters.account === "" || t.accountId === filters.account) &&
      (filters.amountMin === "" || amt >= parseFloat(filters.amountMin)) &&
      (filters.amountMax === "" || amt <= parseFloat(filters.amountMax)) &&
      (filters.dateFrom === "" || date >= filters.dateFrom) &&
      (filters.dateTo === "" || date <= filters.dateTo)
    );
  });

  const sorted = [...filtered].sort((a: any, b: any) => {
    let aVal = a[sortConfig.key];
    let bVal = b[sortConfig.key];

    if (sortConfig.key === "amount") {
      aVal = a.type === "credit" ? a.amount : -a.amount;
      bVal = b.type === "credit" ? b.amount : -b.amount;
    }

    if (aVal < bVal) return sortConfig.direction === "asc" ? -1 : 1;
    if (aVal > bVal) return sortConfig.direction === "asc" ? 1 : -1;
    
    // Secondary sort: if dates are equal, use orderIndex, timestamp, and ID tiebreakers
    if (sortConfig.key === "date") {
      const aIdx = a.orderIndex ?? 0;
      const bIdx = b.orderIndex ?? 0;
      if (aIdx !== bIdx) return sortConfig.direction === "asc" ? aIdx - bIdx : bIdx - aIdx;
      const timeA = getTxTime(a);
      const timeB = getTxTime(b);
      if (timeA !== timeB) return sortConfig.direction === "asc" ? timeA - timeB : timeB - timeA;
      return sortConfig.direction === "asc" ? (a.id || "").localeCompare(b.id || "") : (b.id || "").localeCompare(a.id || "");
    }

    return 0;
  });

  if (transactions.length === 0 && !isAddingInline) {
    return (
      <div className="glass-card" style={{ padding: "1.5rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
          {title && <h3 style={{ fontSize: "1.1rem", fontWeight: "800" }}>{title}</h3>}
          {headerActions}
        </div>
        <p style={{ color: "var(--text-muted)", textAlign: "center", padding: "3rem 0" }}>No transactions found.</p>
      </div>
    );
  }

  const handleSort = (key: string) => {
    setSortConfig((curr) => ({
      key,
      direction: curr.key === key && curr.direction === "asc" ? "desc" : "asc",
    }));
  };

  const uniqueCategories = useMemo(() => {
    const set = new Set([...transactions.map(t => t.category).filter(Boolean), ...categoryList]);
    const withoutOther = Array.from(set).filter(c => c && c.toLowerCase() !== "other").sort((a, b) => a.localeCompare(b));
    return [...withoutOther, "Other"];
  }, [transactions, categoryList]);
  const uniqueAccountIds = Array.from(new Set(transactions.map(t => t.accountId).filter(Boolean)));

  return (
    <div className="glass-card" style={{ padding: "1.5rem" }}>
      {/* Header Row */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.5rem", flexWrap: "wrap", gap: "10px" }}>
        {title && <h3 style={{ fontSize: "1.1rem", fontWeight: "800" }}>
          {title.replace(/\(\d+\)/, `(${filtered.length})`)}
        </h3>}
        
        <div style={{ display: "flex", gap: "10px", alignItems: "center", marginLeft: "auto" }}>
          {headerActions}
          {(filters.description || filters.category || filters.account || filters.amountMin || filters.amountMax || filters.dateFrom || filters.dateTo) && (
            <button onClick={() => setFilters({ description: "", category: "", account: "", amountMin: "", amountMax: "", dateFrom: "", dateTo: "" })} style={{ background: "transparent", border: "1px solid var(--accent)", color: "var(--accent)", padding: "6px 12px", borderRadius: "8px", display: "flex", alignItems: "center", gap: "6px", fontSize: "0.75rem", cursor: "pointer", transition: "all 0.2s ease" }}>
              <XCircle size={14} /> Clear Filters
            </button>
          )}
          <button onClick={() => setShowFilters(!showFilters)} style={{ background: showFilters ? "rgba(99,102,241,0.15)" : "rgba(255,255,255,0.05)", border: "1px solid var(--border-dim)", color: showFilters ? "var(--primary)" : "var(--text-secondary)", padding: "6px 12px", borderRadius: "8px", display: "flex", alignItems: "center", gap: "6px", fontSize: "0.75rem", cursor: "pointer", transition: "all 0.2s ease" }}>
            <Filter size={14} /> {showFilters ? "Hide Filters" : "Filter"}
          </button>
        </div>
      </div>

      {/* Filter Row */}
      {showFilters && (
          <div 
            style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "10px", marginBottom: "1.5rem", padding: "1rem", background: "rgba(0,0,0,0.2)", borderRadius: "10px", border: "1px solid var(--border-dim)", animation: "fadeIn 0.2s ease" }}
          >
            <input type="text" placeholder="Filter by description..." value={filters.description} onChange={(e) => setFilters({...filters, description: e.target.value})} style={{ padding: "8px 12px", borderRadius: "8px", background: "rgba(255,255,255,0.05)", border: "1px solid var(--border-dim)", color: "white", fontSize: "0.8rem", width: "100%" }} />
            <select value={filters.category} onChange={(e) => setFilters({...filters, category: e.target.value})} style={{ padding: "8px 12px", borderRadius: "8px", background: "rgba(255,255,255,0.05)", border: "1px solid var(--border-dim)", color: "white", fontSize: "0.8rem", width: "100%", appearance: "none" }}>
              <option value="" style={{ background: "#1a1a2e" }}>All Categories</option>
              {uniqueCategories.map(c => <option key={c} value={c} style={{ background: "#1a1a2e" }}>{c}</option>)}
            </select>
            <select value={filters.account} onChange={(e) => setFilters({...filters, account: e.target.value})} style={{ padding: "8px 12px", borderRadius: "8px", background: "rgba(255,255,255,0.05)", border: "1px solid var(--border-dim)", color: "white", fontSize: "0.8rem", width: "100%", appearance: "none" }}>
              <option value="" style={{ background: "#1a1a2e" }}>All Accounts</option>
              {uniqueAccountIds.map(id => {
                const name = accounts.find(a => a.id === id)?.name || "Unknown";
                return <option key={id} value={id} style={{ background: "#1a1a2e" }}>{name}</option>
              })}
            </select>
            <input type="number" placeholder="Min Amount..." value={filters.amountMin} onChange={(e) => setFilters({...filters, amountMin: e.target.value})} style={{ padding: "8px 12px", borderRadius: "8px", background: "rgba(255,255,255,0.05)", border: "1px solid var(--border-dim)", color: "white", fontSize: "0.8rem", width: "100%" }} />
            <input type="number" placeholder="Max Amount..." value={filters.amountMax} onChange={(e) => setFilters({...filters, amountMax: e.target.value})} style={{ padding: "8px 12px", borderRadius: "8px", background: "rgba(255,255,255,0.05)", border: "1px solid var(--border-dim)", color: "white", fontSize: "0.8rem", width: "100%" }} />
            <div style={{ position: "relative", width: "100%" }}>
              <span style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", fontSize: "0.7rem", color: "var(--text-muted)", pointerEvents: "none" }}>From</span>
              <input type="date" value={filters.dateFrom} onChange={(e) => setFilters({...filters, dateFrom: e.target.value})} style={{ padding: "8px 12px 8px 45px", borderRadius: "8px", background: "rgba(255,255,255,0.05)", border: "1px solid var(--border-dim)", color: "white", fontSize: "0.8rem", width: "100%" }} />
            </div>
            <div style={{ position: "relative", width: "100%" }}>
              <span style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", fontSize: "0.7rem", color: "var(--text-muted)", pointerEvents: "none" }}>To</span>
              <input type="date" value={filters.dateTo} onChange={(e) => setFilters({...filters, dateTo: e.target.value})} style={{ padding: "8px 12px 8px 30px", borderRadius: "8px", background: "rgba(255,255,255,0.05)", border: "1px solid var(--border-dim)", color: "white", fontSize: "0.8rem", width: "100%" }} />
            </div>
          </div>
        )}

      {/* Conditional Rendering: Table or List */}
      {viewMode === "table" ? (
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ borderBottom: "1px solid var(--border-dim)" }}>
                {[
                  { key: "date", label: "Date" },
                  { key: "description", label: "Description" },
                  { key: "category", label: "Category" },
                  { key: "accountId", label: "Account" },
                  { key: "amount", label: "Amount" },
                  { key: "balance", label: "Balance" },
                ].map((col) => (
                  <th key={col.key} onClick={col.key !== "balance" ? () => handleSort(col.key) : undefined} style={{ padding: "10px 12px", textAlign: "left", fontSize: "0.7rem", fontWeight: "600", color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.5px", cursor: col.key !== "balance" ? "pointer" : "default", userSelect: "none" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                      {col.label}
                      {sortConfig.key === col.key && (
                        sortConfig.direction === "asc" ? <ArrowUp size={12} /> : <ArrowDown size={12} />
                      )}
                    </div>
                  </th>
                ))}
                <th style={{ padding: "10px 12px" }}></th>
              </tr>
            </thead>
            <tbody>
              {/* Inline Add Row */}
              {isAddingInline && (
                <tr style={{ background: "rgba(16, 185, 129, 0.05)", borderBottom: "2px solid rgba(16, 185, 129, 0.2)" }}>
                  <td style={{ padding: "10px 12px" }}>
                    <input type="date" value={newTx.date} onChange={(e) => setNewTx({...newTx, date: e.target.value, month: e.target.value.slice(0, 7)})} style={{ background: "transparent", border: "1px solid var(--border-dim)", color: "white", fontSize: "0.8rem", width: "100%", padding: "4px" }} />
                  </td>
                  <td style={{ padding: "10px 12px" }}>
                    <DescriptionAutocomplete
                      value={newTx.description}
                      onChange={(val) => {
                        const matched = descriptionToCategoryMap.get(val.trim().toLowerCase());
                        if (matched && (!newTx.category || newTx.category === "Other" || newTx.category === categoryList[0])) {
                          setNewTx({...newTx, description: val, category: matched});
                          setCustomCategoryInline("");
                        } else {
                          setNewTx({...newTx, description: val});
                        }
                      }}
                      suggestions={descriptionSuggestions}
                      placeholder="Description..."
                      style={{ background: "transparent", border: "1px solid var(--border-dim)", color: "white", fontSize: "0.8rem", width: "100%", padding: "4px" }}
                    />
                  </td>
                  <td style={{ padding: "10px 12px" }}>
                    <select value={newTx.category} onChange={(e) => setNewTx({...newTx, category: e.target.value})} style={{ background: "#1a1a2e", border: "1px solid var(--border-dim)", color: "white", fontSize: "0.8rem", width: "100%", padding: "4px" }}>
                      {categoryList.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                    {newTx.category === "Other" && (
                      <input
                        type="text"
                        placeholder="Custom category..."
                        value={customCategoryInline}
                        onChange={(e) => setCustomCategoryInline(e.target.value)}
                        style={{ background: "transparent", border: "1px solid var(--border-dim)", color: "white", fontSize: "0.75rem", width: "100%", padding: "4px", marginTop: "4px" }}
                      />
                    )}
                  </td>
                  <td style={{ padding: "10px 12px" }}>
                    <select value={newTx.accountId} onChange={(e) => setNewTx({...newTx, accountId: e.target.value})} style={{ background: "#1a1a2e", border: "1px solid var(--border-dim)", color: "white", fontSize: "0.8rem", width: "100%", padding: "4px" }}>
                      {accounts.map((acc: Account) => <option key={acc.id || acc.name} value={acc.id}>{acc.name}</option>)}
                    </select>
                  </td>
                  <td style={{ padding: "10px 12px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                      <select value={newTx.type} onChange={(e) => setNewTx({...newTx, type: e.target.value as any})} style={{ background: "#1a1a2e", border: "none", color: newTx.type === "credit" ? "#10b981" : "var(--accent)", fontSize: "0.8rem", fontWeight: "700" }}>
                        <option value="debit">-</option>
                        <option value="credit">+</option>
                      </select>
                      <input type="number" placeholder="0" value={newTx.amount || ""} onChange={(e) => setNewTx({...newTx, amount: parseFloat(e.target.value) || 0})} style={{ background: "transparent", border: "1px solid var(--border-dim)", color: "white", fontSize: "0.8rem", width: "80px", padding: "4px" }} />
                    </div>
                  </td>
                  <td style={{ padding: "10px 12px", fontSize: "0.8rem", color: "var(--text-muted)" }}>—</td>
                  <td style={{ padding: "10px 12px", display: "flex", gap: "8px", justifyContent: "flex-end" }}>
                    <button onClick={handleSaveInline} disabled={isSaving} style={{ background: "#10b981", border: "none", color: "white", borderRadius: "6px", padding: "6px", cursor: "pointer" }}>
                      {isSaving ? "..." : <Check size={14} />}
                    </button>
                    <button onClick={() => setIsAddingInline?.(false)} style={{ background: "rgba(255,255,255,0.05)", border: "none", color: "var(--text-secondary)", borderRadius: "6px", padding: "6px", cursor: "pointer" }}>
                      <X size={14} />
                    </button>
                  </td>
                </tr>
              )}

              {sorted.length === 0 && !isAddingInline && (
                <tr>
                  <td colSpan={7} style={{ padding: "3rem 1rem", textAlign: "center", color: "var(--text-muted)", fontSize: "0.85rem" }}>
                    No transactions match the selected filters.
                  </td>
                </tr>
              )}

              {sorted.map((t) => (
                editingTransaction?.id === t.id ? (
                  /* ===== INLINE EDIT ROW ===== */
                  <tr key={t.id} style={{ background: "rgba(99, 102, 241, 0.05)", borderBottom: "2px solid rgba(99, 102, 241, 0.2)" }}>
                    <td style={{ padding: "10px 12px" }}>
                      <input type="date" value={editTx.date || ""} onChange={(e) => setEditTx({...editTx, date: e.target.value})} style={{ background: "transparent", border: "1px solid var(--border-dim)", color: "white", fontSize: "0.8rem", width: "100%", padding: "4px" }} />
                    </td>
                    <td style={{ padding: "10px 12px" }}>
                      <DescriptionAutocomplete
                        value={editTx.description || ""}
                        onChange={(val) => setEditTx({...editTx, description: val})}
                        suggestions={descriptionSuggestions}
                        placeholder="Description..."
                        style={{ background: "transparent", border: "1px solid var(--border-dim)", color: "white", fontSize: "0.8rem", width: "100%", padding: "4px" }}
                      />
                    </td>
                    <td style={{ padding: "10px 12px" }}>
                      <select value={editTx.category || ""} onChange={(e) => setEditTx({...editTx, category: e.target.value})} style={{ background: "#1a1a2e", border: "1px solid var(--border-dim)", color: "white", fontSize: "0.8rem", width: "100%", padding: "4px" }}>
                        {categoryList.map(c => <option key={c} value={c}>{c}</option>)}
                      </select>
                      {editTx.category === "Other" && (
                        <input
                          type="text"
                          placeholder="Custom category..."
                          value={editCustomCategory}
                          onChange={(e) => setEditCustomCategory(e.target.value)}
                          style={{ background: "transparent", border: "1px solid var(--border-dim)", color: "white", fontSize: "0.75rem", width: "100%", padding: "4px", marginTop: "4px" }}
                        />
                      )}
                    </td>
                    <td style={{ padding: "10px 12px" }}>
                      <select value={editTx.accountId || ""} onChange={(e) => setEditTx({...editTx, accountId: e.target.value})} style={{ background: "#1a1a2e", border: "1px solid var(--border-dim)", color: "white", fontSize: "0.8rem", width: "100%", padding: "4px" }}>
                        {accounts.map((acc: Account) => <option key={acc.id || acc.name} value={acc.id}>{acc.name}</option>)}
                      </select>
                    </td>
                    <td style={{ padding: "10px 12px" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                        <select value={editTx.type || "debit"} onChange={(e) => setEditTx({...editTx, type: e.target.value as any})} style={{ background: "#1a1a2e", border: "none", color: editTx.type === "credit" ? "#10b981" : "var(--accent)", fontSize: "0.8rem", fontWeight: "700" }}>
                          <option value="debit">-</option>
                          <option value="credit">+</option>
                        </select>
                        <input type="number" placeholder="0" value={editTx.amount || ""} onChange={(e) => setEditTx({...editTx, amount: parseFloat(e.target.value) || 0})} style={{ background: "transparent", border: "1px solid var(--border-dim)", color: "white", fontSize: "0.8rem", width: "80px", padding: "4px" }} />
                      </div>
                    </td>
                    <td style={{ padding: "10px 12px", fontSize: "0.8rem", color: "var(--text-muted)" }}>—</td>
                    <td style={{ padding: "10px 12px", display: "flex", gap: "8px", justifyContent: "flex-end" }}>
                      <button onClick={handleSaveEdit} disabled={isEditSaving} style={{ background: "var(--primary)", border: "none", color: "white", borderRadius: "6px", padding: "6px", cursor: "pointer" }}>
                        {isEditSaving ? "..." : <Check size={14} />}
                      </button>
                      <button onClick={() => setEditingTransaction?.(null)} style={{ background: "rgba(255,255,255,0.05)", border: "none", color: "var(--text-secondary)", borderRadius: "6px", padding: "6px", cursor: "pointer" }}>
                        <X size={14} />
                      </button>
                    </td>
                  </tr>
                ) : (
                  /* ===== NORMAL DISPLAY ROW ===== */
                  <tr key={t.id} style={{ borderBottom: "1px solid rgba(255,255,255,0.03)" }}>
                    <td style={{ padding: "10px 12px", fontSize: "0.8rem", color: "var(--text-secondary)" }}>{formatDateDisplay(t.date)}</td>
                    <td style={{ padding: "10px 12px", fontSize: "0.8rem", fontWeight: "500" }}>{t.description}</td>
                    <td style={{ padding: "10px 12px" }}>
                      {quickCategoryTxId === t.id ? (
                        <div style={{ display: "flex", flexDirection: "column", gap: "4px", minWidth: "150px" }} onClick={(e) => e.stopPropagation()}>
                          <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                            <select
                              value={quickSelectedCategory}
                              onChange={(e) => {
                                const val = e.target.value;
                                setQuickSelectedCategory(val);
                                if (val !== "Other") {
                                  handleQuickCategorySave(t, val);
                                }
                              }}
                              autoFocus
                              style={{
                                background: "#1a1a2e",
                                border: "1px solid var(--primary)",
                                color: "white",
                                fontSize: "0.75rem",
                                padding: "4px 8px",
                                borderRadius: "6px",
                                outline: "none",
                                width: "100%",
                              }}
                            >
                              {categoryList.map(c => (
                                <option key={c} value={c} style={{ background: "#1a1a2e" }}>{c}</option>
                              ))}
                            </select>
                            <button
                              onClick={() => { setQuickCategoryTxId(null); setQuickCustomCategory(""); }}
                              style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer", padding: "2px" }}
                              title="Cancel"
                            >
                              <X size={12} />
                            </button>
                          </div>
                          {quickSelectedCategory === "Other" && (
                            <div style={{ display: "flex", alignItems: "center", gap: "4px", marginTop: "2px" }}>
                              <input
                                type="text"
                                placeholder="New category..."
                                value={quickCustomCategory}
                                onChange={(e) => setQuickCustomCategory(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    handleQuickCategorySave(t, "Other", quickCustomCategory);
                                  } else if (e.key === "Escape") {
                                    setQuickCategoryTxId(null);
                                    setQuickCustomCategory("");
                                  }
                                }}
                                autoFocus
                                style={{
                                  background: "rgba(255,255,255,0.08)",
                                  border: "1px solid var(--primary)",
                                  color: "white",
                                  fontSize: "0.75rem",
                                  padding: "4px 6px",
                                  borderRadius: "4px",
                                  outline: "none",
                                  flex: 1,
                                }}
                              />
                              <button
                                onClick={() => handleQuickCategorySave(t, "Other", quickCustomCategory)}
                                disabled={!quickCustomCategory.trim()}
                                style={{
                                  background: "var(--primary)",
                                  border: "none",
                                  color: "white",
                                  borderRadius: "4px",
                                  padding: "4px 6px",
                                  fontSize: "0.7rem",
                                  cursor: "pointer",
                                }}
                                title="Save Category"
                              >
                                <Check size={12} />
                              </button>
                            </div>
                          )}
                        </div>
                      ) : (
                        <button
                          onClick={() => {
                            setQuickCategoryTxId(t.id!);
                            setQuickSelectedCategory(t.category || "Other");
                            setQuickCustomCategory("");
                          }}
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "5px",
                            fontSize: "0.7rem",
                            padding: "3px 8px",
                            borderRadius: "6px",
                            background: "rgba(99,102,241,0.1)",
                            color: "var(--primary)",
                            border: "1px solid transparent",
                            cursor: "pointer",
                            transition: "all 0.15s ease",
                          }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.borderColor = "rgba(99,102,241,0.4)";
                            e.currentTarget.style.background = "rgba(99,102,241,0.2)";
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.borderColor = "transparent";
                            e.currentTarget.style.background = "rgba(99,102,241,0.1)";
                          }}
                          title="Click to change category"
                        >
                          <span>{t.category || "Other"}</span>
                          <ChevronDown size={11} style={{ opacity: 0.6 }} />
                        </button>
                      )}
                    </td>
                    <td style={{ padding: "10px 12px", fontSize: "0.8rem", color: "var(--text-secondary)" }}>
                      {accounts.find((a: Account) => a.id === t.accountId)?.name || (t as any).account || "Unknown"}
                    </td>
                    <td style={{ padding: "10px 12px", fontSize: "0.85rem", fontWeight: "700", color: t.type === "credit" ? "#10b981" : "var(--accent)" }}>
                      {t.type === "credit" ? "+" : "-"}{formatCurrency(t.amount)}
                    </td>
                    <td style={{ padding: "10px 12px", fontSize: "0.8rem", fontWeight: "600", color: (balanceMap.get(t.id!) ?? 0) >= 0 ? "rgba(255,255,255,0.7)" : "var(--accent)" }}>
                      {t.id && balanceMap.has(t.id) ? formatCurrency(balanceMap.get(t.id)!) : "—"}
                    </td>
                    <td style={{ padding: "10px 12px", display: "flex", gap: "8px", justifyContent: "flex-end" }}>
                      <button onClick={() => { onEdit(t); }} style={{ background: "none", border: "none", color: "var(--primary)", cursor: "pointer", opacity: 0.7 }} title="Edit">
                        <Edit2 size={14} />
                      </button>
                      <button onClick={() => t.id && onDelete(t.id)} style={{ background: "none", border: "none", color: "var(--accent)", cursor: "pointer", opacity: 0.7 }} title="Delete">
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                )
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        /* Modern List View */
        <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          {sorted.map((t) => (
            <div 
              key={t.id} 
              className="tx-list-item"
              style={{ 
                display: "flex", 
                alignItems: "center", 
                padding: "14px 16px", 
                background: "rgba(255,255,255,0.02)", 
                border: "1px solid rgba(255,255,255,0.02)", 
                borderRadius: "12px", 
                transition: "all 0.2s ease" 
              }}
              onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(255,255,255,0.04)"; e.currentTarget.style.borderColor = "var(--border-dim)"; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = "rgba(255,255,255,0.02)"; e.currentTarget.style.borderColor = "rgba(255,255,255,0.02)"; }}
            >
              {/* Left: Date & Desc */}
              <div style={{ flex: 1.5, display: "flex", flexDirection: "column", gap: "4px" }}>
                <div style={{ fontWeight: "700", fontSize: "0.9rem", color: "white" }}>{t.description}</div>
                <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                  {formatDateDisplay(t.date)} &nbsp;•&nbsp; {accounts.find(a => a.id === t.accountId)?.name || "Unknown"}
                </div>
              </div>

              {/* Middle: Category Pill */}
              <div style={{ flex: 1, display: "flex", alignItems: "center" }}>
                {quickCategoryTxId === t.id ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: "4px", minWidth: "150px" }} onClick={(e) => e.stopPropagation()}>
                    <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                      <select
                        value={quickSelectedCategory}
                        onChange={(e) => {
                          const val = e.target.value;
                          setQuickSelectedCategory(val);
                          if (val !== "Other") {
                            handleQuickCategorySave(t, val);
                          }
                        }}
                        autoFocus
                        style={{
                          background: "#1a1a2e",
                          border: "1px solid var(--primary)",
                          color: "white",
                          fontSize: "0.75rem",
                          padding: "4px 8px",
                          borderRadius: "6px",
                          outline: "none",
                          width: "100%",
                        }}
                      >
                        {categoryList.map(c => (
                          <option key={c} value={c} style={{ background: "#1a1a2e" }}>{c}</option>
                        ))}
                      </select>
                      <button
                        onClick={() => { setQuickCategoryTxId(null); setQuickCustomCategory(""); }}
                        style={{ background: "transparent", border: "none", color: "var(--text-muted)", cursor: "pointer", padding: "2px" }}
                        title="Cancel"
                      >
                        <X size={12} />
                      </button>
                    </div>
                    {quickSelectedCategory === "Other" && (
                      <div style={{ display: "flex", alignItems: "center", gap: "4px", marginTop: "2px" }}>
                        <input
                          type="text"
                          placeholder="New category..."
                          value={quickCustomCategory}
                          onChange={(e) => setQuickCustomCategory(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              handleQuickCategorySave(t, "Other", quickCustomCategory);
                            } else if (e.key === "Escape") {
                              setQuickCategoryTxId(null);
                              setQuickCustomCategory("");
                            }
                          }}
                          autoFocus
                          style={{
                            background: "rgba(255,255,255,0.08)",
                            border: "1px solid var(--primary)",
                            color: "white",
                            fontSize: "0.75rem",
                            padding: "4px 6px",
                            borderRadius: "4px",
                            outline: "none",
                            flex: 1,
                          }}
                        />
                        <button
                          onClick={() => handleQuickCategorySave(t, "Other", quickCustomCategory)}
                          disabled={!quickCustomCategory.trim()}
                          style={{
                            background: "var(--primary)",
                            border: "none",
                            color: "white",
                            borderRadius: "4px",
                            padding: "4px 6px",
                            fontSize: "0.7rem",
                            cursor: "pointer",
                          }}
                          title="Save Category"
                        >
                          <Check size={12} />
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <button
                    onClick={() => {
                      setQuickCategoryTxId(t.id!);
                      setQuickSelectedCategory(t.category || "Other");
                      setQuickCustomCategory("");
                    }}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "4px",
                      fontSize: "0.7rem",
                      padding: "4px 10px",
                      borderRadius: "20px",
                      background: "rgba(99,102,241,0.1)",
                      color: "var(--primary)",
                      fontWeight: "600",
                      textTransform: "uppercase",
                      letterSpacing: "0.5px",
                      border: "1px solid transparent",
                      cursor: "pointer",
                      transition: "all 0.15s ease",
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.borderColor = "rgba(99,102,241,0.4)";
                      e.currentTarget.style.background = "rgba(99,102,241,0.2)";
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.borderColor = "transparent";
                      e.currentTarget.style.background = "rgba(99,102,241,0.1)";
                    }}
                    title="Click to change category"
                  >
                    <span>{t.category || "Other"}</span>
                    <ChevronDown size={11} style={{ opacity: 0.6 }} />
                  </button>
                )}
              </div>

              {/* Right: Amount & Actions */}
              <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "flex-end", gap: "16px" }}>
                <div style={{ fontSize: "1rem", fontWeight: "800", color: t.type === "credit" ? "#10b981" : "var(--accent)", textAlign: "right" }}>
                  {t.type === "credit" ? "+" : "-"}{formatCurrency(t.amount)}
                </div>
                <div style={{ display: "flex", gap: "8px", opacity: 0.8 }}>
                  <button onClick={() => onEdit(t)} style={{ background: "rgba(255,255,255,0.05)", border: "none", color: "var(--text-secondary)", borderRadius: "6px", padding: "6px", cursor: "pointer", transition: "all 0.2s" }} onMouseEnter={(e) => { e.currentTarget.style.background="rgba(99,102,241,0.1)"; e.currentTarget.style.color="var(--primary)"}} onMouseLeave={(e) => { e.currentTarget.style.background="rgba(255,255,255,0.05)"; e.currentTarget.style.color="var(--text-secondary)"}}>
                    <Edit2 size={14} />
                  </button>
                  <button onClick={() => t.id && onDelete(t.id)} style={{ background: "rgba(255,255,255,0.05)", border: "none", color: "var(--text-secondary)", borderRadius: "6px", padding: "6px", cursor: "pointer", transition: "all 0.2s" }} onMouseEnter={(e) => { e.currentTarget.style.background="rgba(244, 63, 94, 0.1)"; e.currentTarget.style.color="var(--accent)"}} onMouseLeave={(e) => { e.currentTarget.style.background="rgba(255,255,255,0.05)"; e.currentTarget.style.color="var(--text-secondary)"}}>
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function StatCard({ title, value, change, positive, icon }: { title: string; value: string; change: string; positive: boolean; icon: any }) {
  return (
    <div className="glass-card" style={{ padding: "1.25rem" }}>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "0.75rem" }}>
        <p style={{ color: "var(--text-secondary)", fontSize: "0.8rem", fontWeight: "500" }}>{title}</p>
        <div style={{ width: "30px", height: "30px", borderRadius: "8px", background: "rgba(255,255,255,0.05)", display: "flex", alignItems: "center", justifyContent: "center" }}>
          {icon}
        </div>
      </div>
      <h4 style={{ fontSize: "1.5rem", fontWeight: "800", marginBottom: "4px" }}>{value}</h4>
      <span style={{ fontSize: "0.75rem", fontWeight: "600", color: positive ? "#10b981" : "var(--accent)" }}>{change}</span>
    </div>
  );
}
