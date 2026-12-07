"use client";

import { useEffect, useState, useMemo } from "react";
import { useAuth } from "@/lib/AuthContext";
import { useRouter } from "next/navigation";
import {
  User,
  Mail,
  AtSign,
  Save,
  ArrowLeft,
  KeyRound,
  Shield,
  Calendar,
  CheckCircle,
  Lock,
  Eye,
  EyeOff,
  LogOut,
  Settings2,
  Sparkles,
  AlertTriangle,
  AlertCircle,
  Upload,
  Trash2,
  Filter,
  ChevronDown,
  Tag,
  Plus,
  Check,
  X,
  Pencil,
  Search,
  Database,
  Layers,
  HardDrive,
  ChevronRight,
  RefreshCw,
  Sliders,
} from "lucide-react";
import Link from "next/link";
import { collection, query, where, getDocs, writeBatch, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import {
  subscribeToAccounts,
  subscribeToCategories,
  subscribeToTransactions,
  addCustomCategory,
  renameCategory,
  deleteCategory,
  CATEGORIES,
  type Account,
  type Transaction,
} from "@/lib/dataManager";

type SettingsTab = "profile" | "security" | "categories" | "data";

export default function ProfilePage() {
  const { user, loading: authLoading, getUserProfile, updateUserProfile, changePassword, changeUsername, changeEmail, resetPassword, logout } = useAuth();
  const router = useRouter();

  // Navigation tab state
  const [activeTab, setActiveTab] = useState<SettingsTab>("profile");

  // Profile fields state
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [initialUsername, setInitialUsername] = useState("");
  const [email, setEmail] = useState("");
  const [initialEmail, setInitialEmail] = useState("");
  const [emailConfirmPassword, setEmailConfirmPassword] = useState("");
  const [createdAt, setCreatedAt] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resettingPassword, setResettingPassword] = useState(false);
  const [success, setSuccess] = useState("");
  const [error, setError] = useState("");

  // Password change state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrentPass, setShowCurrentPass] = useState(false);
  const [showNewPass, setShowNewPass] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordSuccess, setPasswordSuccess] = useState("");
  const [passwordError, setPasswordError] = useState("");

  // Delete transactions state
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [deleteMode, setDeleteMode] = useState<"all" | "account" | "dateRange">("all");
  const [selectedAccount, setSelectedAccount] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteResult, setDeleteResult] = useState("");
  const [deleteError, setDeleteError] = useState("");

  // Data Validation & Category Management State
  const [categories, setCategories] = useState<string[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [categorySearch, setCategorySearch] = useState("");
  const [newCatName, setNewCatName] = useState("");
  const [isAddingCat, setIsAddingCat] = useState(false);
  const [editingCatName, setEditingCatName] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [isRenamingCat, setIsRenamingCat] = useState(false);
  const [catToDelete, setCatToDelete] = useState<{ name: string; count: number } | null>(null);
  const [catFallback, setCatFallback] = useState("Other");
  const [isDeletingCat, setIsDeletingCat] = useState(false);
  const [catActionSuccess, setCatActionSuccess] = useState("");
  const [catActionError, setCatActionError] = useState("");

  useEffect(() => {
    if (!authLoading && !user) {
      router.push("/");
    }
  }, [user, authLoading, router]);

  // Subscribe to accounts for transaction purging filter
  useEffect(() => {
    if (!user) return;
    const unsub = subscribeToAccounts(user.uid, (accs) => setAccounts(accs));
    return () => unsub();
  }, [user]);

  // Subscribe to categories and transactions for Data Validation
  useEffect(() => {
    if (!user) return;
    const unsubCats = subscribeToCategories(user.uid, (cats) => setCategories(cats));
    const unsubTxns = subscribeToTransactions(user.uid, (txs) => setTransactions(txs));
    return () => {
      unsubCats();
      unsubTxns();
    };
  }, [user]);

  const categoryStats = useMemo(() => {
    const countMap = new Map<string, number>();
    transactions.forEach((t) => {
      const cat = (t.category || "Other").trim();
      countMap.set(cat, (countMap.get(cat) || 0) + 1);
    });

    const catSet = new Set<string>();
    categories.filter((c) => c && c.toLowerCase() !== "other").forEach((c) => catSet.add(c.trim()));
    transactions.forEach((t) => {
      const c = t.category?.trim();
      if (c && c.toLowerCase() !== "other") catSet.add(c);
    });

    const sortedList = Array.from(catSet).sort((a, b) => a.localeCompare(b));
    sortedList.push("Other");

    return sortedList.map((name) => ({
      name,
      count: countMap.get(name) || 0,
      isSystem: CATEGORIES.some((c) => c.toLowerCase() === name.toLowerCase()),
      isOther: name.toLowerCase() === "other",
    }));
  }, [categories, transactions]);

  const filteredCategories = useMemo(() => {
    if (!categorySearch.trim()) return categoryStats;
    const q = categorySearch.toLowerCase().trim();
    return categoryStats.filter((c) => c.name.toLowerCase().includes(q));
  }, [categoryStats, categorySearch]);

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCatName.trim();
    if (!trimmed || !user) return;
    setCatActionError("");
    setCatActionSuccess("");
    setIsAddingCat(true);
    try {
      if (categoryStats.some((c) => c.name.toLowerCase() === trimmed.toLowerCase())) {
        throw new Error("Category already exists.");
      }
      await addCustomCategory(user.uid, trimmed);
      setNewCatName("");
      setCatActionSuccess(`Category "${trimmed}" added successfully!`);
      setTimeout(() => setCatActionSuccess(""), 4000);
    } catch (err: any) {
      setCatActionError(err.message || "Failed to add category");
    } finally {
      setIsAddingCat(false);
    }
  };

  const handleRenameCategory = async (oldName: string) => {
    const trimmedNew = renameValue.trim();
    if (!trimmedNew || !user) return;
    if (trimmedNew.toLowerCase() === oldName.toLowerCase()) {
      setEditingCatName(null);
      return;
    }
    setCatActionError("");
    setCatActionSuccess("");
    setIsRenamingCat(true);
    try {
      const updatedCount = await renameCategory(user.uid, oldName, trimmedNew);
      setEditingCatName(null);
      setRenameValue("");
      setCatActionSuccess(`Renamed "${oldName}" to "${trimmedNew}" (${updatedCount} transactions updated)`);
      setTimeout(() => setCatActionSuccess(""), 4000);
    } catch (err: any) {
      setCatActionError(err.message || "Failed to rename category");
    } finally {
      setIsRenamingCat(false);
    }
  };

  const confirmDeleteCategory = async () => {
    if (!catToDelete || !user) return;
    setCatActionError("");
    setCatActionSuccess("");
    setIsDeletingCat(true);
    try {
      const reassignedCount = await deleteCategory(user.uid, catToDelete.name, catFallback);
      setCatActionSuccess(`Deleted category "${catToDelete.name}". ${reassignedCount} transactions reassigned to "${catFallback}".`);
      setCatToDelete(null);
      setTimeout(() => setCatActionSuccess(""), 4000);
    } catch (err: any) {
      setCatActionError(err.message || "Failed to delete category");
    } finally {
      setIsDeletingCat(false);
    }
  };

  useEffect(() => {
    if (!user) return;
    const loadProfile = async () => {
      try {
        const profile = await getUserProfile();
        if (profile) {
          setDisplayName(profile.displayName || profile.username || "");
          setUsername(profile.username || "");
          setInitialUsername(profile.username || "");
          const resolvedEmail = profile.email || user.email || "";
          setEmail(resolvedEmail);
          setInitialEmail(resolvedEmail);
          setCreatedAt(profile.createdAt || "");
        } else {
          const resolvedEmail = user.email || "";
          setEmail(resolvedEmail);
          setInitialEmail(resolvedEmail);
        }
      } catch (err) {
        console.error("Failed to load profile:", err);
      } finally {
        setLoading(false);
      }
    };
    loadProfile();
  }, [user]);

  const handleSave = async () => {
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const messages: string[] = [];
      await updateUserProfile({ displayName: displayName.trim() });

      const trimmedUsername = username.trim();
      if (trimmedUsername && trimmedUsername.toLowerCase() !== initialUsername.toLowerCase()) {
        await changeUsername(trimmedUsername);
        setInitialUsername(trimmedUsername);
        messages.push("username");
      }

      const trimmedEmail = email.trim();
      let emailStatus: "updated" | "verification_sent" | null = null;
      if (trimmedEmail && trimmedEmail.toLowerCase() !== initialEmail.toLowerCase()) {
        emailStatus = await changeEmail(trimmedEmail, emailConfirmPassword);
        if (emailStatus === "updated") {
          setInitialEmail(trimmedEmail);
          messages.push("email");
        }
        setEmailConfirmPassword("");
      }

      if (emailStatus === "verification_sent") {
        setSuccess(`Profile saved! Verification link sent to ${trimmedEmail} — click it to complete your email change.`);
      } else if (messages.length > 0) {
        setSuccess(`Profile & ${messages.join(" + ")} updated successfully!`);
      } else {
        setSuccess("Profile updated successfully!");
      }
      setTimeout(() => setSuccess(""), 5000);
    } catch (err: any) {
      setError(err.message || "Failed to update profile");
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async () => {
    setPasswordError("");
    setPasswordSuccess("");

    if (newPassword.length < 6) {
      setPasswordError("New password must be at least 6 characters");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("New passwords do not match");
      return;
    }
    if (currentPassword === newPassword) {
      setPasswordError("New password must be different from current password");
      return;
    }

    setChangingPassword(true);
    try {
      await changePassword(currentPassword, newPassword);
      setPasswordSuccess("Password changed successfully!");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setTimeout(() => setPasswordSuccess(""), 4000);
    } catch (err: any) {
      if (err.code === "auth/wrong-password" || err.code === "auth/invalid-credential") {
        setPasswordError("Current password is incorrect");
      } else if (err.code === "auth/weak-password") {
        setPasswordError("New password is too weak. Use at least 6 characters");
      } else {
        setPasswordError(err.message);
      }
    } finally {
      setChangingPassword(false);
    }
  };

  const handleForgotPassword = async () => {
    if (!email) {
      setPasswordError("Email address not found. Please try again later.");
      return;
    }

    setPasswordError("");
    setPasswordSuccess("");
    setResettingPassword(true);

    try {
      await resetPassword(email);
      setPasswordSuccess(`A password reset link has been sent to ${email}`);
      setTimeout(() => setPasswordSuccess(""), 6000);
    } catch (err: any) {
      setPasswordError(err.message || "Failed to send password reset email.");
    } finally {
      setResettingPassword(false);
    }
  };

  const handleDeleteTransactions = async () => {
    const modeLabel =
      deleteMode === "all"
        ? "ALL transactions"
        : deleteMode === "account"
        ? `all transactions for ${selectedAccount}`
        : `transactions from ${dateFrom} to ${dateTo}`;

    if (!confirm(`Are you sure you want to delete ${modeLabel}? This action cannot be undone.`)) return;
    if (deleteMode === "all" && !confirm("Please confirm again. ALL transaction history will be permanently wiped.")) return;

    setDeleting(true);
    setDeleteResult("");
    setDeleteError("");

    try {
      const batchSize = 400;
      const txQuery = query(collection(db, "transactions"), where("userId", "==", user!.uid));
      const txSnap = await getDocs(txQuery);
      let toDelete = txSnap.docs;

      if (deleteMode === "account") {
        toDelete = toDelete.filter((d) => {
          const data = d.data();
          return data.account === selectedAccount || data.account_name === selectedAccount;
        });
      } else if (deleteMode === "dateRange") {
        toDelete = toDelete.filter((d) => {
          const date = d.data().date;
          return date && date >= dateFrom && date <= dateTo;
        });
      }

      if (toDelete.length === 0) {
        setDeleteResult("No transactions found matching the filter.");
        setDeleting(false);
        return;
      }

      for (let i = 0; i < toDelete.length; i += batchSize) {
        const batch = writeBatch(db);
        toDelete.slice(i, i + batchSize).forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }

      const accSnap = await getDocs(query(collection(db, "accounts"), where("userId", "==", user!.uid)));
      const remainingTxSnap = await getDocs(query(collection(db, "transactions"), where("userId", "==", user!.uid)));
      const remainingTxs = remainingTxSnap.docs.map((d) => d.data());

      for (const accDoc of accSnap.docs) {
        const accData = accDoc.data();
        if (deleteMode === "all") {
          await updateDoc(accDoc.ref, { balance: 0, openingBalance: 0 });
        } else {
          const accTxs = remainingTxs.filter((t: any) => t.account === accData.name || t.accountId === accDoc.id);
          const credits = accTxs.filter((t: any) => t.type === "credit").reduce((s: number, t: any) => s + (t.amount || 0), 0);
          const debits = accTxs.filter((t: any) => t.type === "debit").reduce((s: number, t: any) => s + (t.amount || 0), 0);
          const newBalance = (accData.openingBalance || 0) + credits - debits;
          await updateDoc(accDoc.ref, { balance: newBalance });
        }
      }

      setDeleteResult(`Successfully deleted ${toDelete.length} transaction${toDelete.length !== 1 ? "s" : ""}.`);
    } catch (err: any) {
      setDeleteError(err.message || "Failed to delete transactions.");
    } finally {
      setDeleting(false);
    }
  };

  if (authLoading || !user || loading) {
    return (
      <div className="flex-center" style={{ minHeight: "100vh", background: "var(--bg-dark)" }}>
        <div style={{ width: "40px", height: "40px", border: "4px solid var(--border-dim)", borderTopColor: "var(--primary)", borderRadius: "50%", animation: "spin 1s linear infinite" }} />
      </div>
    );
  }

  const memberSince = createdAt
    ? new Date(createdAt).toLocaleDateString("en-IN", { year: "numeric", month: "long", day: "numeric" })
    : "Member";

  const inputStyle: React.CSSProperties = {
    width: "100%",
    padding: "13px 14px 13px 44px",
    borderRadius: "10px",
    background: "rgba(255,255,255,0.03)",
    border: "1px solid var(--border-dim)",
    color: "white",
    fontSize: "0.88rem",
    outline: "none",
    transition: "all 0.25s ease",
  };

  const readOnlyStyle: React.CSSProperties = {
    ...inputStyle,
    color: "var(--text-muted)",
    cursor: "not-allowed",
    background: "rgba(0,0,0,0.25)",
    border: "1px solid rgba(255,255,255,0.03)",
  };

  const labelStyle: React.CSSProperties = {
    fontSize: "0.72rem",
    fontWeight: "700",
    color: "var(--text-muted)",
    marginBottom: "8px",
    display: "block",
    textTransform: "uppercase",
    letterSpacing: "0.5px",
  };

  const tabs = [
    {
      id: "profile" as SettingsTab,
      label: "Profile & Identity",
      subtitle: "Personal info & preferences",
      icon: User,
      badge: "Active",
    },
    {
      id: "security" as SettingsTab,
      label: "Security & Login",
      subtitle: "Password & access credentials",
      icon: Shield,
      badge: "Protected",
    },
    {
      id: "categories" as SettingsTab,
      label: "Data Validation",
      subtitle: "Categories & taxonomy rules",
      icon: Database,
      badge: `${categoryStats.length}`,
    },
    {
      id: "data" as SettingsTab,
      label: "Data & Maintenance",
      subtitle: "Import & historical records purge",
      icon: HardDrive,
      badge: "Storage",
    },
  ];

  return (
    <div className="profile-page-shell" style={{ minHeight: "100vh", background: "var(--bg-dark)", padding: "2.5rem 3rem", overflowX: "hidden" }}>
      <div style={{ maxWidth: "1400px", margin: "0 auto", display: "flex", flexDirection: "column", gap: "2rem" }}>
        
        {/* Top Header Bar */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "1rem" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
            <Link
              href="/dashboard"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
                color: "var(--text-secondary)",
                fontSize: "0.85rem",
                textDecoration: "none",
                background: "rgba(255,255,255,0.03)",
                padding: "8px 16px",
                borderRadius: "20px",
                border: "1px solid var(--border-dim)",
                transition: "all 0.2s",
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.color = "white";
                e.currentTarget.style.background = "rgba(255,255,255,0.08)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.color = "var(--text-secondary)";
                e.currentTarget.style.background = "rgba(255,255,255,0.03)";
              }}
            >
              <ArrowLeft size={16} /> Dashboard
            </Link>
            <div>
              <h1 style={{ fontSize: "1.45rem", fontWeight: "800", color: "white", letterSpacing: "-0.5px" }}>
                Settings & Preferences
              </h1>
              <p style={{ fontSize: "0.82rem", color: "var(--text-muted)" }}>
                Manage account authentication, profile parameters, and validation taxonomies
              </p>
            </div>
          </div>

          {/* Quick User Chip */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "10px",
              padding: "6px 14px",
              borderRadius: "30px",
              background: "rgba(255, 255, 255, 0.03)",
              border: "1px solid var(--border-dim)",
            }}
          >
            <div
              style={{
                width: "28px",
                height: "28px",
                borderRadius: "50%",
                background: "linear-gradient(135deg, var(--primary), var(--secondary))",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontWeight: "700",
                fontSize: "0.8rem",
                color: "white",
              }}
            >
              {(displayName || username || "U").charAt(0).toUpperCase()}
            </div>
            <div style={{ display: "flex", flexDirection: "column" }}>
              <span style={{ fontSize: "0.8rem", fontWeight: "600", color: "white", lineHeight: 1.2 }}>
                {displayName || username}
              </span>
              <span style={{ fontSize: "0.68rem", color: "#10b981", display: "flex", alignItems: "center", gap: "4px" }}>
                <span style={{ width: "6px", height: "6px", borderRadius: "50%", background: "#10b981", display: "inline-block" }} />
                Online
              </span>
            </div>
          </div>
        </div>

        {/* Modern 2-Column Split Workspace */}
        <div style={{ display: "grid", gridTemplateColumns: "320px 1fr", gap: "2rem", alignItems: "start" }} className="settings-grid">
          
          {/* LEFT SIDEBAR: Nav + Identity */}
          <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem", position: "sticky", top: "2rem" }} className="settings-sidebar">
            
            {/* Identity Card */}
            <div className="glass-card" style={{ padding: "1.5rem", borderRadius: "1rem", border: "1px solid rgba(255,255,255,0.06)" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
                <div
                  style={{
                    width: "56px",
                    height: "56px",
                    borderRadius: "16px",
                    background: "linear-gradient(135deg, var(--primary), var(--secondary))",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: "1.4rem",
                    fontWeight: "800",
                    color: "white",
                    boxShadow: "0 8px 20px rgba(99, 102, 241, 0.3)",
                    border: "2px solid rgba(255, 255, 255, 0.15)",
                    position: "relative",
                    flexShrink: 0,
                  }}
                >
                  {(displayName || username || "U").charAt(0).toUpperCase()}
                  <div style={{ position: "absolute", bottom: "-2px", right: "-2px", background: "#10b981", width: "14px", height: "14px", borderRadius: "50%", border: "2px solid #0f172a" }} />
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <h3 style={{ fontSize: "1.05rem", fontWeight: "700", color: "white", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {displayName || username}
                  </h3>
                  <p style={{ fontSize: "0.78rem", color: "var(--text-muted)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    @{username}
                  </p>
                  <div style={{ display: "inline-flex", alignItems: "center", gap: "4px", marginTop: "4px", fontSize: "0.7rem", color: "#fcd34d" }}>
                    <Sparkles size={11} /> Prime Member
                  </div>
                </div>
              </div>
            </div>

            {/* Vertical Tab Navigation */}
            <div className="glass-card" style={{ padding: "0.5rem", borderRadius: "1rem", border: "1px solid rgba(255,255,255,0.06)", display: "flex", flexDirection: "column", gap: "4px" }}>
              {tabs.map((tab) => {
                const isActive = activeTab === tab.id;
                const Icon = tab.icon;

                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      padding: "12px 14px",
                      borderRadius: "10px",
                      border: "none",
                      background: isActive ? "rgba(99, 102, 241, 0.14)" : "transparent",
                      borderLeft: isActive ? "3px solid var(--primary)" : "3px solid transparent",
                      color: isActive ? "white" : "var(--text-secondary)",
                      cursor: "pointer",
                      textAlign: "left",
                      transition: "all 0.2s ease",
                      width: "100%",
                    }}
                    onMouseEnter={(e) => {
                      if (!isActive) {
                        e.currentTarget.style.background = "rgba(255, 255, 255, 0.03)";
                        e.currentTarget.style.color = "white";
                      }
                    }}
                    onMouseLeave={(e) => {
                      if (!isActive) {
                        e.currentTarget.style.background = "transparent";
                        e.currentTarget.style.color = "var(--text-secondary)";
                      }
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0 }}>
                      <div
                        style={{
                          width: "32px",
                          height: "32px",
                          borderRadius: "8px",
                          background: isActive ? "rgba(99, 102, 241, 0.2)" : "rgba(255, 255, 255, 0.03)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          color: isActive ? "var(--primary)" : "var(--text-muted)",
                          flexShrink: 0,
                        }}
                      >
                        <Icon size={16} />
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: "0.84rem", fontWeight: isActive ? "700" : "500" }}>{tab.label}</div>
                        <div style={{ fontSize: "0.7rem", color: "var(--text-muted)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{tab.subtitle}</div>
                      </div>
                    </div>

                    <span
                      style={{
                        fontSize: "0.68rem",
                        padding: "2px 8px",
                        borderRadius: "12px",
                        background: isActive ? "rgba(99, 102, 241, 0.25)" : "rgba(255, 255, 255, 0.05)",
                        color: isActive ? "white" : "var(--text-muted)",
                        fontWeight: "600",
                        marginLeft: "6px",
                      }}
                    >
                      {tab.badge}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Quick Actions at Bottom of Sidebar */}
            <div className="glass-card" style={{ padding: "0.75rem", borderRadius: "1rem", border: "1px solid rgba(255,255,255,0.06)", display: "flex", flexDirection: "column", gap: "8px" }}>

              <button
                type="button"
                onClick={async () => {
                  await logout();
                  router.push("/");
                }}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "8px",
                  background: "rgba(244, 63, 94, 0.05)",
                  border: "1px solid rgba(244, 63, 94, 0.15)",
                  color: "var(--accent)",
                  padding: "10px 14px",
                  borderRadius: "8px",
                  fontSize: "0.8rem",
                  fontWeight: "600",
                  cursor: "pointer",
                  transition: "all 0.2s",
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = "rgba(244, 63, 94, 0.12)";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = "rgba(244, 63, 94, 0.05)";
                }}
              >
                <LogOut size={14} /> Sign Out
              </button>
            </div>
          </div>

          {/* RIGHT PANE: Focused Workspace for Active Tab */}
          <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }} className="settings-content">
            
            {/* TAB 1: PROFILE & IDENTITY */}
            {activeTab === "profile" && (
              <div className="glass-card animate-in fade-in" style={{ padding: "2.25rem", borderRadius: "1.25rem" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "1.75rem", borderBottom: "1px solid var(--border-dim)", paddingBottom: "1.25rem" }}>
                  <div style={{ width: "42px", height: "42px", borderRadius: "12px", background: "rgba(99,102,241,0.12)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <User size={20} color="var(--primary)" />
                  </div>
                  <div>
                    <h2 style={{ fontSize: "1.2rem", fontWeight: "700", color: "white" }}>Personal Information</h2>
                    <p style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>Update your display name and view account metadata.</p>
                  </div>
                </div>

                {success && (
                  <div style={{ padding: "12px 16px", borderRadius: "10px", background: "rgba(16, 185, 129, 0.1)", border: "1px solid rgba(16, 185, 129, 0.25)", color: "#10b981", fontSize: "0.85rem", marginBottom: "1.5rem", display: "flex", alignItems: "center", gap: "10px" }}>
                    <CheckCircle size={18} /> {success}
                  </div>
                )}
                {error && (
                  <div style={{ padding: "12px 16px", borderRadius: "10px", background: "rgba(244, 63, 94, 0.1)", border: "1px solid rgba(244, 63, 94, 0.25)", color: "var(--accent)", fontSize: "0.85rem", marginBottom: "1.5rem", display: "flex", alignItems: "center", gap: "10px" }}>
                    <AlertCircle size={18} /> {error}
                  </div>
                )}

                <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
                  <div>
                    <label style={labelStyle}>Display Name</label>
                    <div style={{ position: "relative" }}>
                      <User size={18} style={{ position: "absolute", left: "16px", top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }} />
                      <input
                        type="text"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Your display name"
                        style={inputStyle}
                        onFocus={(e) => { e.target.style.borderColor = "var(--primary)"; e.target.style.background = "rgba(99,102,241,0.05)"; }}
                        onBlur={(e) => { e.target.style.borderColor = "var(--border-dim)"; e.target.style.background = "rgba(255,255,255,0.03)"; }}
                      />
                    </div>
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1.5rem" }} className="form-grid">
                    <div>
                      <label style={labelStyle}>Username Handle</label>
                      <div style={{ position: "relative" }}>
                        <AtSign size={18} style={{ position: "absolute", left: "16px", top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }} />
                        <input
                          type="text"
                          value={username}
                          onChange={(e) => setUsername(e.target.value)}
                          placeholder="Your username"
                          style={inputStyle}
                          onFocus={(e) => { e.target.style.borderColor = "var(--primary)"; e.target.style.background = "rgba(99,102,241,0.05)"; }}
                          onBlur={(e) => { e.target.style.borderColor = "var(--border-dim)"; e.target.style.background = "rgba(255,255,255,0.03)"; }}
                        />
                      </div>
                    </div>

                    <div>
                      <label style={labelStyle}>Registered Email</label>
                      <div style={{ position: "relative" }}>
                        <Mail size={18} style={{ position: "absolute", left: "16px", top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }} />
                        <input
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="Your email address"
                          style={inputStyle}
                          onFocus={(e) => { e.target.style.borderColor = "var(--primary)"; e.target.style.background = "rgba(99,102,241,0.05)"; }}
                          onBlur={(e) => { e.target.style.borderColor = "var(--border-dim)"; e.target.style.background = "rgba(255,255,255,0.03)"; }}
                        />
                      </div>
                    </div>
                  </div>

                  {email.trim().toLowerCase() !== initialEmail.trim().toLowerCase() && (
                    <div>
                      <label style={labelStyle}>Current Password (required to change email)</label>
                      <div style={{ position: "relative" }}>
                        <Lock size={18} style={{ position: "absolute", left: "16px", top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }} />
                        <input
                          type="password"
                          value={emailConfirmPassword}
                          onChange={(e) => setEmailConfirmPassword(e.target.value)}
                          placeholder="Enter your current password to confirm email change"
                          style={inputStyle}
                          onFocus={(e) => { e.target.style.borderColor = "var(--primary)"; e.target.style.background = "rgba(99,102,241,0.05)"; }}
                          onBlur={(e) => { e.target.style.borderColor = "var(--border-dim)"; e.target.style.background = "rgba(255,255,255,0.03)"; }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Account Timeline Card */}
                  <div style={{ padding: "14px 18px", borderRadius: "10px", background: "rgba(255, 255, 255, 0.02)", border: "1px solid var(--border-dim)", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "10px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                      <Calendar size={18} color="var(--primary)" />
                      <div>
                        <div style={{ fontSize: "0.82rem", fontWeight: "600", color: "white" }}>Member Since</div>
                        <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>{memberSince}</div>
                      </div>
                    </div>
                    <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", background: "rgba(255, 255, 255, 0.04)", padding: "4px 10px", borderRadius: "6px" }}>
                      UID: {user?.uid.slice(0, 10)}...
                    </div>
                  </div>

                  <div style={{ marginTop: "0.5rem", display: "flex", justifyContent: "flex-end" }}>
                    <button
                      onClick={handleSave}
                      disabled={saving}
                      className="btn-primary"
                      style={{ padding: "12px 24px", fontSize: "0.88rem", display: "flex", alignItems: "center", gap: "8px" }}
                    >
                      {saving ? (
                        <div style={{ width: "16px", height: "16px", border: "2px solid rgba(255,255,255,0.3)", borderTopColor: "white", borderRadius: "50%", animation: "spin 1s linear infinite" }} />
                      ) : (
                        <Save size={16} />
                      )}
                      {saving ? "Saving Changes..." : "Save Profile"}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: SECURITY & LOGIN */}
            {activeTab === "security" && (
              <div className="glass-card animate-in fade-in" style={{ padding: "2.25rem", borderRadius: "1.25rem" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "1.75rem", borderBottom: "1px solid var(--border-dim)", paddingBottom: "1.25rem" }}>
                  <div style={{ width: "42px", height: "42px", borderRadius: "12px", background: "rgba(168, 85, 247, 0.12)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <KeyRound size={20} color="var(--secondary)" />
                  </div>
                  <div>
                    <h2 style={{ fontSize: "1.2rem", fontWeight: "700", color: "white" }}>Security & Credentials</h2>
                    <p style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>Update your master account password and request security reset tokens.</p>
                  </div>
                </div>

                {passwordSuccess && (
                  <div style={{ padding: "12px 16px", borderRadius: "10px", background: "rgba(16, 185, 129, 0.1)", border: "1px solid rgba(16, 185, 129, 0.25)", color: "#10b981", fontSize: "0.85rem", marginBottom: "1.5rem", display: "flex", alignItems: "center", gap: "10px" }}>
                    <CheckCircle size={18} /> {passwordSuccess}
                  </div>
                )}
                {passwordError && (
                  <div style={{ padding: "12px 16px", borderRadius: "10px", background: "rgba(244, 63, 94, 0.1)", border: "1px solid rgba(244, 63, 94, 0.25)", color: "var(--accent)", fontSize: "0.85rem", marginBottom: "1.5rem", display: "flex", alignItems: "center", gap: "10px" }}>
                    <AlertCircle size={18} /> {passwordError}
                  </div>
                )}

                <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
                  <div>
                    <label style={labelStyle}>Current Password</label>
                    <div style={{ position: "relative" }}>
                      <Lock size={18} style={{ position: "absolute", left: "16px", top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }} />
                      <input
                        type={showCurrentPass ? "text" : "password"}
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        placeholder="Enter your current password"
                        style={inputStyle}
                        onFocus={(e) => { e.target.style.borderColor = "var(--secondary)"; e.target.style.background = "rgba(168, 85, 247, 0.05)"; }}
                        onBlur={(e) => { e.target.style.borderColor = "var(--border-dim)"; e.target.style.background = "rgba(255,255,255,0.03)"; }}
                      />
                      <button
                        type="button"
                        onClick={() => setShowCurrentPass(!showCurrentPass)}
                        style={{ position: "absolute", right: "16px", top: "50%", transform: "translateY(-50%)", background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer", padding: "4px" }}
                      >
                        {showCurrentPass ? <EyeOff size={18} /> : <Eye size={18} />}
                      </button>
                    </div>
                    <div style={{ marginTop: "8px", textAlign: "right" }}>
                      <button
                        onClick={handleForgotPassword}
                        disabled={resettingPassword}
                        style={{
                          background: "none",
                          border: "none",
                          color: "var(--secondary)",
                          fontSize: "0.8rem",
                          fontWeight: "600",
                          cursor: "pointer",
                          textDecoration: "underline",
                          opacity: resettingPassword ? 0.6 : 1,
                        }}
                      >
                        {resettingPassword ? "Sending link..." : "Forgot Password?"}
                      </button>
                    </div>
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1.5rem" }} className="form-grid">
                    <div>
                      <label style={labelStyle}>New Password</label>
                      <div style={{ position: "relative" }}>
                        <KeyRound size={18} style={{ position: "absolute", left: "16px", top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }} />
                        <input
                          type={showNewPass ? "text" : "password"}
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder="Min. 6 characters"
                          style={inputStyle}
                          onFocus={(e) => { e.target.style.borderColor = "var(--secondary)"; e.target.style.background = "rgba(168, 85, 247, 0.05)"; }}
                          onBlur={(e) => { e.target.style.borderColor = "var(--border-dim)"; e.target.style.background = "rgba(255,255,255,0.03)"; }}
                        />
                        <button
                          type="button"
                          onClick={() => setShowNewPass(!showNewPass)}
                          style={{ position: "absolute", right: "16px", top: "50%", transform: "translateY(-50%)", background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer", padding: "4px" }}
                        >
                          {showNewPass ? <EyeOff size={18} /> : <Eye size={18} />}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label style={labelStyle}>Confirm New Password</label>
                      <div style={{ position: "relative" }}>
                        <KeyRound size={18} style={{ position: "absolute", left: "16px", top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }} />
                        <input
                          type="password"
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="Repeat new password"
                          style={inputStyle}
                          onFocus={(e) => { e.target.style.borderColor = "var(--secondary)"; e.target.style.background = "rgba(168, 85, 247, 0.05)"; }}
                          onBlur={(e) => { e.target.style.borderColor = "var(--border-dim)"; e.target.style.background = "rgba(255,255,255,0.03)"; }}
                        />
                      </div>
                    </div>
                  </div>

                  <div style={{ marginTop: "1rem", display: "flex", justifyContent: "flex-end" }}>
                    <button
                      onClick={handleChangePassword}
                      disabled={changingPassword || !currentPassword || !newPassword || !confirmPassword}
                      className="btn-primary"
                      style={{
                        padding: "12px 26px",
                        fontSize: "0.88rem",
                        background: "linear-gradient(135deg, var(--secondary), #7c3aed)",
                        opacity: (!currentPassword || !newPassword || !confirmPassword) ? 0.5 : 1,
                      }}
                    >
                      {changingPassword ? <div style={{ width: "16px", height: "16px", border: "2px solid rgba(255,255,255,0.3)", borderTopColor: "white", borderRadius: "50%", animation: "spin 1s linear infinite" }} /> : <KeyRound size={16} />}
                      {changingPassword ? "Updating Password..." : "Update Password"}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: DATA VALIDATION & CATEGORIES */}
            {activeTab === "categories" && (
              <div className="glass-card animate-in fade-in" style={{ padding: "2.25rem", borderRadius: "1.25rem" }}>
                <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", flexWrap: "wrap", gap: "1rem", marginBottom: "1.5rem", borderBottom: "1px solid var(--border-dim)", paddingBottom: "1.25rem" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                    <div style={{ width: "42px", height: "42px", borderRadius: "12px", background: "rgba(99, 102, 241, 0.12)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                      <Database size={20} color="var(--primary)" />
                    </div>
                    <div>
                      <h2 style={{ fontSize: "1.2rem", fontWeight: "700", color: "white" }}>Data Validation & Taxonomy</h2>
                      <p style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>Manage transaction categories. Rename or delete categories with automated transaction reassignment.</p>
                    </div>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <span style={{ fontSize: "0.75rem", padding: "4px 10px", borderRadius: "20px", background: "rgba(99, 102, 241, 0.12)", color: "var(--primary)", border: "1px solid rgba(99, 102, 241, 0.25)", fontWeight: "600" }}>
                      {categoryStats.length} Total
                    </span>
                    <span style={{ fontSize: "0.75rem", padding: "4px 10px", borderRadius: "20px", background: "rgba(16, 185, 129, 0.12)", color: "#10b981", border: "1px solid rgba(16, 185, 129, 0.25)", fontWeight: "600" }}>
                      {categoryStats.filter((c) => c.count > 0).length} In Use
                    </span>
                  </div>
                </div>

                {catActionSuccess && (
                  <div style={{ marginBottom: "1.25rem", padding: "12px 16px", borderRadius: "10px", background: "rgba(16, 185, 129, 0.1)", border: "1px solid rgba(16, 185, 129, 0.3)", color: "#34d399", display: "flex", alignItems: "center", gap: "10px", fontSize: "0.85rem" }}>
                    <Check size={18} />
                    <span>{catActionSuccess}</span>
                  </div>
                )}
                {catActionError && (
                  <div style={{ marginBottom: "1.25rem", padding: "12px 16px", borderRadius: "10px", background: "rgba(244, 63, 94, 0.1)", border: "1px solid rgba(244, 63, 94, 0.3)", color: "#fb7185", display: "flex", alignItems: "center", gap: "10px", fontSize: "0.85rem" }}>
                    <AlertCircle size={18} />
                    <span>{catActionError}</span>
                  </div>
                )}

                {/* Add New Category Input */}
                <form onSubmit={handleAddCategory} style={{ display: "flex", flexWrap: "wrap", gap: "10px", marginBottom: "1.5rem" }}>
                  <div style={{ position: "relative", flex: "1 1 200px", minWidth: 0 }}>
                    <Tag size={16} color="var(--text-muted)" style={{ position: "absolute", left: "14px", top: "50%", transform: "translateY(-50%)" }} />
                    <input
                      type="text"
                      placeholder="Enter new validated category name (e.g. Subscriptions, Freelance, Groceries)..."
                      value={newCatName}
                      onChange={(e) => setNewCatName(e.target.value)}
                      style={{
                        width: "100%",
                        padding: "12px 14px 12px 42px",
                        borderRadius: "10px",
                        background: "rgba(255, 255, 255, 0.03)",
                        border: "1px solid var(--border-dim)",
                        color: "white",
                        fontSize: "0.88rem",
                        outline: "none",
                      }}
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isAddingCat || !newCatName.trim()}
                    className="btn-primary"
                    style={{
                      padding: "12px 20px",
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      fontSize: "0.85rem",
                      fontWeight: "600",
                      whiteSpace: "nowrap",
                      opacity: (!newCatName.trim() || isAddingCat) ? 0.6 : 1,
                    }}
                  >
                    {isAddingCat ? (
                      <div style={{ width: "16px", height: "16px", border: "2px solid rgba(255,255,255,0.3)", borderTopColor: "white", borderRadius: "50%", animation: "spin 1s linear infinite" }} />
                    ) : (
                      <Plus size={16} />
                    )}
                    Add Category
                  </button>
                </form>

                {/* Search & Filter Bar */}
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", marginBottom: "1rem", gap: "12px" }}>
                  <div style={{ position: "relative", maxWidth: "320px", width: "100%" }}>
                    <Search size={15} color="var(--text-muted)" style={{ position: "absolute", left: "12px", top: "50%", transform: "translateY(-50%)" }} />
                    <input
                      type="text"
                      placeholder="Search categories..."
                      value={categorySearch}
                      onChange={(e) => setCategorySearch(e.target.value)}
                      style={{
                        width: "100%",
                        padding: "8px 12px 8px 34px",
                        borderRadius: "8px",
                        background: "rgba(255, 255, 255, 0.03)",
                        border: "1px solid var(--border-dim)",
                        color: "white",
                        fontSize: "0.82rem",
                        outline: "none",
                      }}
                    />
                    {categorySearch && (
                      <button
                        type="button"
                        onClick={() => setCategorySearch("")}
                        style={{ position: "absolute", right: "10px", top: "50%", transform: "translateY(-50%)", background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer", padding: "2px" }}
                      >
                        <X size={14} />
                      </button>
                    )}
                  </div>
                  <div style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
                    Showing {filteredCategories.length} of {categoryStats.length}
                  </div>
                </div>

                {/* Categories List */}
                <div style={{ display: "flex", flexDirection: "column", gap: "8px", maxHeight: "480px", overflowY: "auto", paddingRight: "4px" }}>
                  {filteredCategories.length === 0 ? (
                    <div style={{ textAlign: "center", padding: "2.5rem 1rem", color: "var(--text-muted)", fontSize: "0.88rem", background: "rgba(255, 255, 255, 0.01)", borderRadius: "10px", border: "1px dashed var(--border-dim)" }}>
                      No categories found matching &quot;{categorySearch}&quot;
                    </div>
                  ) : (
                    filteredCategories.map((cat) => {
                      const isEditing = editingCatName === cat.name;

                      return (
                        <div
                          key={cat.name}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            padding: "10px 14px",
                            borderRadius: "10px",
                            background: isEditing ? "rgba(99, 102, 241, 0.08)" : "rgba(255, 255, 255, 0.02)",
                            border: isEditing ? "1px solid rgba(99, 102, 241, 0.4)" : "1px solid var(--border-dim)",
                            transition: "all 0.2s ease",
                          }}
                        >
                          {/* Left: Name and Badges */}
                          <div style={{ display: "flex", alignItems: "center", gap: "10px", flex: 1, minWidth: 0 }}>
                            <Tag size={15} color={cat.isOther ? "#f59e0b" : "var(--primary)"} style={{ flexShrink: 0 }} />

                            {isEditing ? (
                              <div style={{ display: "flex", alignItems: "center", gap: "8px", flex: 1, maxWidth: "340px" }}>
                                <input
                                  type="text"
                                  value={renameValue}
                                  onChange={(e) => setRenameValue(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") handleRenameCategory(cat.name);
                                    if (e.key === "Escape") setEditingCatName(null);
                                  }}
                                  autoFocus
                                  style={{
                                    width: "100%",
                                    padding: "6px 10px",
                                    borderRadius: "6px",
                                    background: "rgba(0, 0, 0, 0.3)",
                                    border: "1px solid var(--primary)",
                                    color: "white",
                                    fontSize: "0.88rem",
                                    outline: "none",
                                  }}
                                />
                              </div>
                            ) : (
                              <span style={{ fontSize: "0.9rem", fontWeight: "600", color: "white", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                                {cat.name}
                              </span>
                            )}

                            {cat.isOther ? (
                              <span style={{ fontSize: "0.7rem", padding: "2px 7px", borderRadius: "12px", background: "rgba(245, 158, 11, 0.12)", color: "#f59e0b", border: "1px solid rgba(245, 158, 11, 0.25)", fontWeight: "600" }}>
                                Default / Fallback
                              </span>
                            ) : cat.isSystem ? (
                              <span style={{ fontSize: "0.7rem", padding: "2px 7px", borderRadius: "12px", background: "rgba(99, 102, 241, 0.1)", color: "var(--primary)", border: "1px solid rgba(99, 102, 241, 0.2)", fontWeight: "500" }}>
                                Standard
                              </span>
                            ) : (
                              <span style={{ fontSize: "0.7rem", padding: "2px 7px", borderRadius: "12px", background: "rgba(168, 85, 247, 0.1)", color: "#c084fc", border: "1px solid rgba(168, 85, 247, 0.2)", fontWeight: "500" }}>
                                Custom
                              </span>
                            )}

                            <span style={{ fontSize: "0.72rem", color: cat.count > 0 ? "var(--text-muted)" : "rgba(255, 255, 255, 0.25)", marginLeft: "4px" }}>
                              {cat.count} {cat.count === 1 ? "transaction" : "transactions"}
                            </span>
                          </div>

                          {/* Right: Actions */}
                          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                            {isEditing ? (
                              <>
                                <button
                                  onClick={() => handleRenameCategory(cat.name)}
                                  disabled={isRenamingCat || !renameValue.trim()}
                                  title="Save new category name"
                                  style={{
                                    padding: "6px 10px",
                                    borderRadius: "6px",
                                    background: "rgba(16, 185, 129, 0.15)",
                                    border: "1px solid rgba(16, 185, 129, 0.35)",
                                    color: "#34d399",
                                    cursor: "pointer",
                                    display: "flex",
                                    alignItems: "center",
                                    gap: "4px",
                                    fontSize: "0.75rem",
                                    fontWeight: "600",
                                  }}
                                >
                                  {isRenamingCat ? (
                                    <div style={{ width: "12px", height: "12px", border: "2px solid rgba(255,255,255,0.3)", borderTopColor: "white", borderRadius: "50%", animation: "spin 1s linear infinite" }} />
                                  ) : (
                                    <Check size={14} />
                                  )}
                                  Save
                                </button>
                                <button
                                  onClick={() => setEditingCatName(null)}
                                  title="Cancel rename"
                                  style={{
                                    padding: "6px 10px",
                                    borderRadius: "6px",
                                    background: "rgba(255, 255, 255, 0.05)",
                                    border: "1px solid var(--border-dim)",
                                    color: "var(--text-muted)",
                                    cursor: "pointer",
                                    display: "flex",
                                    alignItems: "center",
                                    gap: "4px",
                                    fontSize: "0.75rem",
                                  }}
                                >
                                  <X size={14} />
                                  Cancel
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  onClick={() => {
                                    setEditingCatName(cat.name);
                                    setRenameValue(cat.name);
                                  }}
                                  title="Rename category (cascades to all transactions)"
                                  style={{
                                    padding: "6px 8px",
                                    borderRadius: "6px",
                                    background: "rgba(255, 255, 255, 0.03)",
                                    border: "1px solid var(--border-dim)",
                                    color: "var(--text-muted)",
                                    cursor: "pointer",
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                    transition: "all 0.2s ease",
                                  }}
                                  onMouseEnter={(e) => {
                                    e.currentTarget.style.borderColor = "var(--primary)";
                                    e.currentTarget.style.color = "var(--primary)";
                                  }}
                                  onMouseLeave={(e) => {
                                    e.currentTarget.style.borderColor = "var(--border-dim)";
                                    e.currentTarget.style.color = "var(--text-muted)";
                                  }}
                                >
                                  <Pencil size={14} />
                                </button>

                                {!cat.isOther && (
                                  <button
                                    onClick={() => {
                                      setCatToDelete({ name: cat.name, count: cat.count });
                                      setCatFallback("Other");
                                    }}
                                    title="Delete category"
                                    style={{
                                      padding: "6px 8px",
                                      borderRadius: "6px",
                                      background: "rgba(244, 63, 94, 0.05)",
                                      border: "1px solid rgba(244, 63, 94, 0.2)",
                                      color: "var(--accent)",
                                      cursor: "pointer",
                                      display: "flex",
                                      alignItems: "center",
                                      justifyContent: "center",
                                      transition: "all 0.2s ease",
                                    }}
                                    onMouseEnter={(e) => {
                                      e.currentTarget.style.background = "rgba(244, 63, 94, 0.15)";
                                      e.currentTarget.style.borderColor = "var(--accent)";
                                    }}
                                    onMouseLeave={(e) => {
                                      e.currentTarget.style.background = "rgba(244, 63, 94, 0.05)";
                                      e.currentTarget.style.borderColor = "rgba(244, 63, 94, 0.2)";
                                    }}
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* TAB 4: DATA MANAGEMENT & STORAGE */}
            {activeTab === "data" && (
              <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }} className="animate-in fade-in">
                
                {/* Statement Import CTA Card */}
                <div className="glass-card" style={{ padding: "2rem", borderRadius: "1.25rem", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "1.5rem" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
                    <div style={{ width: "44px", height: "44px", borderRadius: "12px", background: "rgba(99, 102, 241, 0.12)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                      <Upload size={22} color="var(--primary)" />
                    </div>
                    <div>
                      <h3 style={{ fontSize: "1.1rem", fontWeight: "700", color: "white" }}>Statement & Transaction Importer</h3>
                      <p style={{ fontSize: "0.82rem", color: "var(--text-muted)" }}>
                        Upload CSV, Excel, or PDF bank statements into your accounts with automatic category mapping.
                      </p>
                    </div>
                  </div>
                  <Link
                    href="/import"
                    className="btn-primary"
                    style={{ padding: "12px 22px", fontSize: "0.85rem", textDecoration: "none", display: "flex", alignItems: "center", gap: "8px" }}
                  >
                    <Upload size={16} /> Open Importer
                  </Link>
                </div>

                {/* Batch Deletion / Purge Card */}
                <div className="glass-card" style={{ padding: "2.25rem", borderRadius: "1.25rem", borderTop: "4px solid var(--accent)", background: "rgba(244, 63, 94, 0.02)" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "1.5rem" }}>
                    <div style={{ width: "42px", height: "42px", borderRadius: "12px", background: "rgba(244, 63, 94, 0.12)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                      <Trash2 size={20} color="var(--accent)" />
                    </div>
                    <div>
                      <h3 style={{ fontSize: "1.15rem", fontWeight: "700", color: "white" }}>Selective Transaction Purge</h3>
                      <p style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
                        Purge historical transactions by account or date range, and automatically recompute account balances.
                      </p>
                    </div>
                  </div>

                  {/* Filter Mode Selector */}
                  <div style={{ marginBottom: "1.25rem" }}>
                    <label style={labelStyle}>
                      <Filter size={12} style={{ marginRight: "4px", verticalAlign: "middle" }} /> Selection Filter
                    </label>
                    <div style={{ display: "flex", gap: "8px", maxWidth: "420px" }}>
                      {(["all", "account", "dateRange"] as const).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => setDeleteMode(mode)}
                          style={{
                            flex: 1,
                            padding: "9px 12px",
                            borderRadius: "8px",
                            fontSize: "0.78rem",
                            fontWeight: "600",
                            border: deleteMode === mode ? "1px solid var(--accent)" : "1px solid rgba(255,255,255,0.08)",
                            background: deleteMode === mode ? "rgba(244, 63, 94, 0.12)" : "rgba(255,255,255,0.03)",
                            color: deleteMode === mode ? "var(--accent)" : "var(--text-muted)",
                            cursor: "pointer",
                            transition: "all 0.2s ease",
                          }}
                        >
                          {mode === "all" ? "All Transactions" : mode === "account" ? "By Account" : "By Date Range"}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Account Selector */}
                  {deleteMode === "account" && (
                    <div style={{ marginBottom: "1.25rem", maxWidth: "420px" }}>
                      <label style={labelStyle}>Select Target Account</label>
                      <select
                        value={selectedAccount}
                        onChange={(e) => setSelectedAccount(e.target.value)}
                        style={{
                          width: "100%",
                          padding: "11px 14px",
                          borderRadius: "10px",
                          border: "1px solid var(--border-dim)",
                          background: "rgba(255,255,255,0.03)",
                          color: "white",
                          fontSize: "0.85rem",
                          cursor: "pointer",
                          outline: "none",
                        }}
                      >
                        <option value="" style={{ background: "#0f172a" }}>-- Choose an account --</option>
                        {accounts.map((acc) => (
                          <option key={acc.id} value={acc.name} style={{ background: "#0f172a" }}>{acc.name}</option>
                        ))}
                      </select>
                    </div>
                  )}

                  {/* Date Range Picker */}
                  {deleteMode === "dateRange" && (
                    <div style={{ display: "flex", gap: "12px", marginBottom: "1.25rem", maxWidth: "420px" }}>
                      <div style={{ flex: 1 }}>
                        <label style={labelStyle}>From Date</label>
                        <input
                          type="date"
                          value={dateFrom}
                          onChange={(e) => setDateFrom(e.target.value)}
                          style={{
                            width: "100%",
                            padding: "10px 12px",
                            borderRadius: "10px",
                            border: "1px solid var(--border-dim)",
                            background: "rgba(255,255,255,0.03)",
                            color: "white",
                            fontSize: "0.85rem",
                            outline: "none",
                            colorScheme: "dark",
                          }}
                        />
                      </div>
                      <div style={{ flex: 1 }}>
                        <label style={labelStyle}>To Date</label>
                        <input
                          type="date"
                          value={dateTo}
                          onChange={(e) => setDateTo(e.target.value)}
                          style={{
                            width: "100%",
                            padding: "10px 12px",
                            borderRadius: "10px",
                            border: "1px solid var(--border-dim)",
                            background: "rgba(255,255,255,0.03)",
                            color: "white",
                            fontSize: "0.85rem",
                            outline: "none",
                            colorScheme: "dark",
                          }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Caution Alert */}
                  <div style={{ padding: "12px 16px", borderRadius: "10px", background: "rgba(245, 158, 11, 0.08)", border: "1px solid rgba(245, 158, 11, 0.2)", color: "#f59e0b", fontSize: "0.82rem", lineHeight: "1.5", marginBottom: "1.25rem" }}>
                    <AlertTriangle size={15} style={{ marginRight: "6px", verticalAlign: "middle" }} />
                    <strong>Caution:</strong>{" "}
                    {deleteMode === "all"
                      ? "This will permanently purge ALL transaction records and reset your account balances to 0."
                      : deleteMode === "account"
                      ? `This will remove all transactions for "${selectedAccount || "the selected account"}" and recalculate its balance.`
                      : "This will permanently delete transactions in the selected date range and recompute balances."}
                  </div>

                  {deleteResult && (
                    <div style={{ padding: "12px 16px", borderRadius: "10px", background: "rgba(16, 185, 129, 0.08)", border: "1px solid rgba(16, 185, 129, 0.2)", color: "#10b981", fontSize: "0.85rem", display: "flex", alignItems: "center", gap: "8px", marginBottom: "1rem" }}>
                      <CheckCircle size={16} /> {deleteResult}
                    </div>
                  )}
                  {deleteError && (
                    <div style={{ padding: "12px 16px", borderRadius: "10px", background: "rgba(244, 63, 94, 0.08)", border: "1px solid rgba(244, 63, 94, 0.2)", color: "var(--accent)", fontSize: "0.85rem", marginBottom: "1rem" }}>
                      {deleteError}
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={deleting || (deleteMode === "account" && !selectedAccount) || (deleteMode === "dateRange" && (!dateFrom || !dateTo))}
                    onClick={handleDeleteTransactions}
                    style={{
                      padding: "12px 24px",
                      borderRadius: "10px",
                      fontSize: "0.85rem",
                      fontWeight: "700",
                      border: "none",
                      background: "rgba(244, 63, 94, 0.15)",
                      color: "var(--accent)",
                      cursor: deleting ? "not-allowed" : "pointer",
                      transition: "all 0.2s ease",
                      opacity: (deleting || (deleteMode === "account" && !selectedAccount) || (deleteMode === "dateRange" && (!dateFrom || !dateTo))) ? 0.5 : 1,
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "8px",
                    }}
                    onMouseOver={(e) => { if (!deleting) e.currentTarget.style.background = "rgba(244, 63, 94, 0.25)"; }}
                    onMouseOut={(e) => { if (!deleting) e.currentTarget.style.background = "rgba(244, 63, 94, 0.15)"; }}
                  >
                    {deleting ? (
                      <div style={{ width: "14px", height: "14px", border: "2px solid rgba(244,63,94,0.3)", borderTopColor: "var(--accent)", borderRadius: "50%", animation: "spin 1s linear infinite" }} />
                    ) : (
                      <Trash2 size={16} />
                    )}
                    {deleting
                      ? "Purging Records..."
                      : deleteMode === "all"
                      ? "Delete All Transactions"
                      : deleteMode === "account"
                      ? "Delete Account Transactions"
                      : "Delete Transactions in Range"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Delete Category Confirmation Modal */}
      {catToDelete && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: "rgba(0, 0, 0, 0.75)",
            backdropFilter: "blur(6px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 9999,
            padding: "1rem",
          }}
          onClick={() => !isDeletingCat && setCatToDelete(null)}
        >
          <div
            className="glass-card"
            style={{
              maxWidth: "460px",
              width: "100%",
              padding: "2rem",
              borderRadius: "1rem",
              border: "1px solid rgba(244, 63, 94, 0.3)",
              background: "rgba(15, 23, 42, 0.95)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "1rem" }}>
              <div style={{ width: "40px", height: "40px", borderRadius: "10px", background: "rgba(244, 63, 94, 0.12)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <Trash2 size={20} color="var(--accent)" />
              </div>
              <div>
                <h3 style={{ fontSize: "1.15rem", fontWeight: "700", color: "white" }}>Delete Category</h3>
                <p style={{ fontSize: "0.82rem", color: "var(--text-muted)" }}>Confirm category removal</p>
              </div>
            </div>

            <p style={{ fontSize: "0.88rem", color: "rgba(255, 255, 255, 0.8)", marginBottom: "1rem", lineHeight: "1.5" }}>
              Are you sure you want to delete <strong style={{ color: "white" }}>&quot;{catToDelete.name}&quot;</strong>?
              {catToDelete.count > 0 ? (
                <> This category is currently assigned to <strong style={{ color: "var(--accent)" }}>{catToDelete.count} transaction(s)</strong>.</>
              ) : (
                <> There are currently no transactions assigned to this category.</>
              )}
            </p>

            {catToDelete.count > 0 && (
              <div style={{ marginBottom: "1.25rem" }}>
                <label style={{ display: "block", fontSize: "0.8rem", fontWeight: "600", color: "var(--text-muted)", marginBottom: "6px" }}>
                  Reassign existing transactions to:
                </label>
                <select
                  value={catFallback}
                  onChange={(e) => setCatFallback(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "10px 12px",
                    borderRadius: "8px",
                    background: "rgba(255, 255, 255, 0.05)",
                    border: "1px solid var(--border-dim)",
                    color: "white",
                    fontSize: "0.88rem",
                    outline: "none",
                  }}
                >
                  {categoryStats
                    .filter((c) => c.name.toLowerCase() !== catToDelete.name.toLowerCase())
                    .map((c) => (
                      <option key={c.name} value={c.name} style={{ background: "#0f172a", color: "white" }}>
                        {c.name} {c.name.toLowerCase() === "other" ? "(Recommended fallback)" : ""}
                      </option>
                    ))}
                </select>
              </div>
            )}

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "1.5rem" }}>
              <button
                type="button"
                onClick={() => setCatToDelete(null)}
                disabled={isDeletingCat}
                style={{
                  padding: "10px 18px",
                  borderRadius: "8px",
                  background: "rgba(255, 255, 255, 0.05)",
                  border: "1px solid var(--border-dim)",
                  color: "white",
                  fontSize: "0.85rem",
                  cursor: "pointer",
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeleteCategory}
                disabled={isDeletingCat}
                style={{
                  padding: "10px 18px",
                  borderRadius: "8px",
                  background: "var(--accent)",
                  border: "none",
                  color: "white",
                  fontWeight: "600",
                  fontSize: "0.85rem",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  opacity: isDeletingCat ? 0.7 : 1,
                }}
              >
                {isDeletingCat ? (
                  <div style={{ width: "14px", height: "14px", border: "2px solid rgba(255,255,255,0.3)", borderTopColor: "white", borderRadius: "50%", animation: "spin 1s linear infinite" }} />
                ) : (
                  <Trash2 size={16} />
                )}
                {isDeletingCat ? "Deleting..." : "Delete Category"}
              </button>
            </div>
          </div>
        </div>
      )}

      <style dangerouslySetInnerHTML={{__html: `
        @media (max-width: 900px) {
          .settings-grid {
            grid-template-columns: 1fr !important;
          }
          .settings-sidebar {
            position: relative !important;
            top: 0 !important;
          }
        }
        @media (max-width: 600px) {
          .form-grid {
            grid-template-columns: 1fr !important;
          }
        }
      `}} />
    </div>
  );
}
