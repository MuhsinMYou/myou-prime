import {
  collection,
  addDoc,
  getDocs,
  getDoc,
  query,
  where,
  orderBy,
  onSnapshot,
  doc,
  updateDoc,
  deleteDoc,
  Timestamp,
  writeBatch,
} from "firebase/firestore";
import { db } from "./firebase";

// ---- Types ----
export interface Transaction {
  id?: string;
  date: string;
  description: string;
  amount: number;
  type: "credit" | "debit";
  category: string;
  accountId: string;
  month: string; // e.g. "2025-06"
  userId: string;
  account?: string; // Cache bank name for DB readability
  createdAt?: any;
  orderIndex?: number; // Stable sort within the same date
  source?: "manual" | "android_listener";
  rawNotificationHash?: string;
}

export interface Account {
  id?: string;
  name: string;
  type: "bank" | "credit_card" | "loan" | "wallet";
  balance: number;
  openingBalance?: number;
  limit?: number;
  userId: string;
  color: string;
  createdAt?: any;
}

// ---- Categories ----
export const CATEGORIES = [
  "Transportation",
  "Bills & Utilities",
  "Health & Fitness",
  "Food & Dining",
  "Loan EMI",
  "Cash Withdrawal",
  "Cash Deposit",
  "Income",
  "UPI Transfer",
  "Cash Transfer",
  "Interest",
  "Cashback",
  "Entertainment",
  "Shopping",
  "Subscriptions",
  "Fuel",
  "Rent",
  "Reversal",
  "Salary",
  "Credit Card Payment",
  "Personal Care",
  "Groceries",
  "Gift",
  "Other",
];

export interface CustomCategory {
  id?: string;
  name: string;
  userId: string;
  createdAt?: any;
}

export async function addCustomCategory(userId: string, categoryName: string) {
  const trimmed = categoryName.trim();
  if (!trimmed || trimmed.toLowerCase() === "other") return "";

  // Check if it exists in Firestore categories
  const q = query(
    collection(db, "categories"),
    where("userId", "==", userId)
  );
  const snap = await getDocs(q);
  const existing = snap.docs.find(d => (d.data().name || "").toLowerCase() === trimmed.toLowerCase());
  if (existing) {
    if (existing.data().isDeleted) {
      await updateDoc(existing.ref, { isDeleted: false });
    }
    return existing.id;
  }

  const docRef = await addDoc(collection(db, "categories"), {
    name: trimmed,
    isDeleted: false,
    userId,
    createdAt: Timestamp.now(),
  });
  return docRef.id;
}

export async function renameCategory(userId: string, oldName: string, newName: string) {
  const trimmedNew = newName.trim();
  const trimmedOld = oldName.trim();
  if (!trimmedNew) throw new Error("Category name cannot be empty");
  if (trimmedNew.toLowerCase() === trimmedOld.toLowerCase()) return 0;
  if (trimmedNew.toLowerCase() === "other") throw new Error("Cannot rename a category to 'Other'");

  const catQ = query(collection(db, "categories"), where("userId", "==", userId));
  const catSnap = await getDocs(catQ);
  const existingOldDoc = catSnap.docs.find(d => (d.data().name || "").toLowerCase() === trimmedOld.toLowerCase());
  const existingNewDoc = catSnap.docs.find(d => (d.data().name || "").toLowerCase() === trimmedNew.toLowerCase());

  if (existingOldDoc) {
    if (existingNewDoc) {
      await deleteDoc(existingOldDoc.ref);
    } else {
      await updateDoc(existingOldDoc.ref, { name: trimmedNew, isDeleted: false });
    }
  } else {
    // If old was a standard default category, mark old as deleted so it doesn't reappear
    if (CATEGORIES.some(c => c.toLowerCase() === trimmedOld.toLowerCase())) {
      await addDoc(collection(db, "categories"), {
        name: trimmedOld,
        isDeleted: true,
        userId,
        createdAt: Timestamp.now(),
      });
    }
    // And add new category if not existing
    if (!existingNewDoc) {
      await addDoc(collection(db, "categories"), {
        name: trimmedNew,
        isDeleted: false,
        userId,
        createdAt: Timestamp.now(),
      });
    }
  }

  if (existingNewDoc && existingNewDoc.data().isDeleted) {
    await updateDoc(existingNewDoc.ref, { isDeleted: false });
  }

  // Cascade rename to all transactions using the old category name
  const txQ = query(
    collection(db, "transactions"),
    where("userId", "==", userId),
    where("category", "==", trimmedOld)
  );
  const txSnap = await getDocs(txQ);
  const docs = txSnap.docs;

  const batchSize = 400;
  for (let i = 0; i < docs.length; i += batchSize) {
    const batch = writeBatch(db);
    const chunk = docs.slice(i, i + batchSize);
    for (const d of chunk) {
      batch.update(d.ref, { category: trimmedNew });
    }
    await batch.commit();
  }

  return docs.length;
}

export async function deleteCategory(userId: string, categoryName: string, fallbackCategory: string = "Other") {
  const trimmed = categoryName.trim();
  if (!trimmed || trimmed.toLowerCase() === "other") {
    throw new Error("Cannot delete 'Other' category");
  }

  // 1. Mark or update in Firestore categories collection
  const catQ = query(collection(db, "categories"), where("userId", "==", userId));
  const catSnap = await getDocs(catQ);
  const existingDoc = catSnap.docs.find(d => (d.data().name || "").toLowerCase() === trimmed.toLowerCase());
  
  if (existingDoc) {
    await updateDoc(existingDoc.ref, { isDeleted: true });
  } else {
    // Even if it was from standard CATEGORIES, persist a tombstone so it stays deleted
    await addDoc(collection(db, "categories"), {
      name: trimmed,
      isDeleted: true,
      userId,
      createdAt: Timestamp.now(),
    });
  }

  // 2. Reassign any transactions currently using this category to fallbackCategory (default "Other")
  const txQ = query(
    collection(db, "transactions"),
    where("userId", "==", userId),
    where("category", "==", trimmed)
  );
  const txSnap = await getDocs(txQ);
  const docs = txSnap.docs;

  const batchSize = 400;
  for (let i = 0; i < docs.length; i += batchSize) {
    const batch = writeBatch(db);
    const chunk = docs.slice(i, i + batchSize);
    for (const d of chunk) {
      batch.update(d.ref, { category: fallbackCategory });
    }
    await batch.commit();
  }

  return docs.length;
}

export function subscribeToCategories(userId: string, callback: (categories: string[]) => void) {
  const q = query(
    collection(db, "categories"),
    where("userId", "==", userId)
  );

  return onSnapshot(q, (snapshot) => {
    const customCats: string[] = [];
    const deletedCats = new Set<string>();

    snapshot.forEach((d) => {
      const data = d.data();
      const name = (data.name || "").trim();
      if (!name) return;
      if (data.isDeleted) {
        deletedCats.add(name.toLowerCase());
      } else if (name.toLowerCase() !== "other") {
        customCats.push(name);
      }
    });

    const standardWithoutOther = CATEGORIES.filter(
      c => c.toLowerCase() !== "other" && !deletedCats.has(c.toLowerCase())
    );
    const activeCustom = customCats.filter(c => !deletedCats.has(c.toLowerCase()));
    const combinedSet = new Set([...standardWithoutOther, ...activeCustom]);
    const sorted = Array.from(combinedSet).sort((a, b) => a.localeCompare(b));
    callback([...sorted, "Other"]);
  });
}

// ---- Accounts ----
export async function addAccount(data: Omit<Account, "id" | "createdAt">) {
  const docRef = await addDoc(collection(db, "accounts"), {
    ...data,
    createdAt: Timestamp.now(),
  });
  return docRef.id;
}

export async function updateAccount(id: string, data: Partial<Account>) {
  const docRef = doc(db, "accounts", id);

  let oldName = "";
  if (data.name) {
    const snap = await getDoc(docRef);
    oldName = snap.data()?.name || "";
  }

  await updateDoc(docRef, data);

  // Cascade name change to transactions if name was updated
  if (data.name && oldName) {
    try {
      // Find transactions by ID OR by the old name (handling legacy)
      const qById = query(
        collection(db, "transactions"),
        where("accountId", "==", id)
      );
      const qByName = query(
        collection(db, "transactions"),
        where("account", "==", oldName)
      );

      const [snapById, snapByName] = await Promise.all([
        getDocs(qById),
        getDocs(qByName)
      ]);

      const allDocs = [...snapById.docs];
      // Add docs from name search if they aren't already in the list
      snapByName.docs.forEach(d => {
        if (!allDocs.find(ad => ad.id === d.id)) {
          allDocs.push(d);
        }
      });

      if (allDocs.length > 0) {
        const batch = writeBatch(db);
        allDocs.forEach((tDoc) => {
          batch.update(tDoc.ref, {
            account: data.name,
            accountId: id // Also ensure the ID is linked now
          });
        });
        await batch.commit();
        console.log(`Cascaded name change to ${allDocs.length} transactions.`);
      }
    } catch (err) {
      console.error("Failed to cascade account name change:", err);
    }
  }
}

export async function setAccountCurrentBalance(accountId: string, userId: string, targetCurrentBalance: number) {
  const accRef = doc(db, "accounts", accountId);
  const accSnap = await getDoc(accRef);
  if (!accSnap.exists()) return;

  const accData = accSnap.data() as Account;

  // Fetch all transactions for this account
  const qTx = query(collection(db, "transactions"), where("userId", "==", userId));
  const txSnap = await getDocs(qTx);
  const accTxs = txSnap.docs.map(d => d.data()).filter((t: any) => t.accountId === accountId || t.account === accData.name);

  const credits = accTxs.filter((t: any) => t.type === "credit").reduce((s: number, t: any) => s + (t.amount || 0), 0);
  const debits = accTxs.filter((t: any) => t.type === "debit").reduce((s: number, t: any) => s + (t.amount || 0), 0);

  const requiredOpeningBalance = Number((targetCurrentBalance - (credits - debits)).toFixed(2));

  await updateDoc(accRef, {
    openingBalance: requiredOpeningBalance,
    balance: targetCurrentBalance,
  });
}


export async function deleteAccount(id: string) {
  // 1. Delete associated transactions
  const q = query(collection(db, "transactions"), where("accountId", "==", id));
  const snap = await getDocs(q);
  const batch = writeBatch(db);
  snap.forEach((d) => batch.delete(d.ref));
  await batch.commit();

  // 2. Delete account
  const docRef = doc(db, "accounts", id);
  await deleteDoc(docRef);
}

export function subscribeToAccounts(userId: string, callback: (accounts: Account[]) => void) {
  const q = query(
    collection(db, "accounts"),
    where("userId", "==", userId)
  );

  return onSnapshot(q, (snapshot) => {
    const accounts: Account[] = [];
    snapshot.forEach((doc) => {
      accounts.push({ id: doc.id, ...doc.data() } as Account);
    });

    // Fallback client-side sorting to completely bypass the Firebase Index requirement!
    accounts.sort((a, b) => {
      const timeA = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
      const timeB = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
      return timeB - timeA; // Descending order
    });

    callback(accounts);
  });
}

// ---- Transactions ----

// Helper: recalculate and persist the balance for a given account
async function recalcAccountBalance(accountName: string, userId: string) {
  // Find the account doc
  const accQ = query(collection(db, "accounts"), where("userId", "==", userId), where("name", "==", accountName));
  const accSnap = await getDocs(accQ);
  if (accSnap.empty) return;

  const accDoc = accSnap.docs[0];
  const accData = accDoc.data();

  // Sum all transactions for this account
  const txQ = query(collection(db, "transactions"), where("userId", "==", userId));
  const txSnap = await getDocs(txQ);
  const accTxs = txSnap.docs.map(d => d.data()).filter((t: any) => t.account === accountName || t.accountId === accDoc.id);
  const credits = accTxs.filter((t: any) => t.type === "credit").reduce((s: number, t: any) => s + (t.amount || 0), 0);
  const debits = accTxs.filter((t: any) => t.type === "debit").reduce((s: number, t: any) => s + (t.amount || 0), 0);
  const newBalance = (accData.openingBalance || 0) + credits - debits;

  await updateDoc(accDoc.ref, { balance: newBalance });
}

export async function addTransaction(data: Omit<Transaction, "id" | "createdAt">) {
  const docRef = await addDoc(collection(db, "transactions"), {
    ...data,
    createdAt: Timestamp.now(),
  });

  // Update account balance
  const accountName = (data as any).account;
  if (accountName && data.userId) {
    recalcAccountBalance(accountName, data.userId).catch(console.error);
  }

  return docRef.id;
}

export function subscribeToTransactions(
  userId: string,
  callback: (transactions: Transaction[]) => void
) {
  const q = query(
    collection(db, "transactions"),
    where("userId", "==", userId),
    orderBy("createdAt", "desc")
  );

  return onSnapshot(q, (snapshot) => {
    const transactions: Transaction[] = [];
    snapshot.forEach((doc) => {
      transactions.push({ id: doc.id, ...doc.data() } as Transaction);
    });
    callback(transactions);
  });
}

export function subscribeToTransactionsByMonth(
  userId: string,
  month: string,
  callback: (transactions: Transaction[]) => void
) {
  const q = query(
    collection(db, "transactions"),
    where("userId", "==", userId),
    where("month", "==", month),
    orderBy("createdAt", "desc")
  );

  return onSnapshot(q, (snapshot) => {
    const transactions: Transaction[] = [];
    snapshot.forEach((doc) => {
      transactions.push({ id: doc.id, ...doc.data() } as Transaction);
    });
    callback(transactions);
  });
}

export async function deleteTransaction(id: string) {
  // Get transaction data before deleting so we can recalculate account balance
  const txRef = doc(db, "transactions", id);
  const txDoc = await getDoc(txRef);
  const txData = txDoc.exists() ? txDoc.data() : null;

  await deleteDoc(txRef);

  // Recalculate account balance
  if (txData?.account && txData?.userId) {
    recalcAccountBalance(txData.account, txData.userId).catch(console.error);
  }
}

export async function updateTransaction(id: string, data: Partial<Transaction>) {
  await updateDoc(doc(db, "transactions", id), data as any);
}

export async function migrateTransactionsBatch(updates: { id: string, accountId: string }[]) {
  const batch = writeBatch(db);
  updates.forEach(({ id, accountId }) => {
    const ref = doc(db, "transactions", id);
    batch.update(ref, { accountId });
  });
  await batch.commit();
}

// ---- Helpers ----
export function getMonthKey(date: string | Date): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(amount);
}

export function getAvailableMonths(transactions: Transaction[]): string[] {
  const months = new Set(transactions.map((t) => t.month));
  return Array.from(months).sort().reverse();
}

export function getCategoryTotals(transactions: Transaction[]) {
  const totals: Record<string, number> = {};
  transactions
    .filter((t) => t.type === "debit")
    .forEach((t) => {
      totals[t.category] = (totals[t.category] || 0) + Math.abs(t.amount);
    });
  return Object.entries(totals)
    .map(([category, total]) => ({ category, total }))
    .sort((a, b) => b.total - a.total);
}

export function getMonthlyTotals(transactions: Transaction[]) {
  const months: Record<string, { income: number; expense: number }> = {};
  transactions.forEach((t) => {
    if (!months[t.month]) months[t.month] = { income: 0, expense: 0 };
    if (t.type === "credit") {
      months[t.month].income += t.amount;
    } else {
      months[t.month].expense += Math.abs(t.amount);
    }
  });
  return Object.entries(months)
    .map(([month, data]) => ({ month, ...data }))
    .sort((a, b) => a.month.localeCompare(b.month));
}

export async function reconcileTransactions(
  accountId: string,
  accountName: string,
  userId: string,
  transactions: any[]
) {
  console.log(`Starting reconciliation for ${accountName}...`);

  // 1. Delete existing for this account
  const q = query(collection(db, "transactions"), where("accountId", "==", accountId));
  const snap = await getDocs(q);

  const b1 = writeBatch(db);
  snap.forEach(d => b1.delete(d.ref));
  await b1.commit();
  console.log(`Deleted ${snap.size} old transactions.`);

  // 2. Upload new
  let b2 = writeBatch(db);
  let count = 0;
  for (const t of transactions) {
    const newRef = doc(collection(db, "transactions"));
    b2.set(newRef, {
      ...t,
      accountId,
      account: accountName,
      userId,
      createdAt: new Date().toISOString()
    });
    count++;
    if (count % 500 === 0) {
      await b2.commit();
      b2 = writeBatch(db);
    }
  }
  await b2.commit();
  console.log(`Imported ${count} transactions for ${accountName}.`);
  return count;
}
