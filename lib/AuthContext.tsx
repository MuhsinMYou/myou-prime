"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { 
  onAuthStateChanged, 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  signOut, 
  sendPasswordResetEmail,
  updatePassword,
  reauthenticateWithCredential,
  EmailAuthProvider,
  setPersistence,
  browserLocalPersistence,
  User 
} from "firebase/auth";
import { auth, db } from "./firebase";
import { doc, getDoc, setDoc, updateDoc } from "firebase/firestore";

interface UserProfile {
  username: string;
  email: string;
  displayName?: string;
  createdAt?: string;
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  loginByUsername: (username: string, pass: string) => Promise<void>;
  signUpWithUsername: (username: string, email: string, pass: string) => Promise<void>;
  logout: () => Promise<void>;
  resetPassword: (emailOrUsername: string) => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  getUserProfile: () => Promise<UserProfile | null>;
  updateUserProfile: (data: Partial<UserProfile>) => Promise<void>;
}

const SESSION_KEY = "myou_session_login_at";
const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let unsubscribe: (() => void) | undefined;

    const initAuth = async () => {
      try {
        await setPersistence(auth, browserLocalPersistence);
      } catch (err) {
        console.error(err);
      }

      unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
        if (currentUser) {
          const rawLoginAt = typeof window !== "undefined" ? localStorage.getItem(SESSION_KEY) : null;
          const loginAt = rawLoginAt ? parseInt(rawLoginAt, 10) : NaN;

          if (!Number.isFinite(loginAt)) {
            localStorage.setItem(SESSION_KEY, String(Date.now()));
          } else if (Date.now() - loginAt > THREE_DAYS_MS) {
            localStorage.removeItem(SESSION_KEY);
            await signOut(auth);
            setUser(null);
            setLoading(false);
            return;
          }
        }
        setUser(currentUser);
        setLoading(false);
      });
    };

    initAuth();
    return () => unsubscribe?.();
  }, []);

  const loginByUsername = async (username: string, pass: string) => {
    await setPersistence(auth, browserLocalPersistence);
    const usernameDoc = await getDoc(doc(db, "usernames", username.toLowerCase()));
    if (!usernameDoc.exists()) {
      throw new Error("Username not found");
    }
    const { email } = usernameDoc.data();
    await signInWithEmailAndPassword(auth, email, pass);
    if (typeof window !== "undefined") {
      localStorage.setItem(SESSION_KEY, String(Date.now()));
    }
  };

  const signUpWithUsername = async (username: string, email: string, pass: string) => {
    await setPersistence(auth, browserLocalPersistence);
    const usernameRef = doc(db, "usernames", username.toLowerCase());
    const usernameDoc = await getDoc(usernameRef);
    
    if (usernameDoc.exists()) {
      throw new Error("Username already taken");
    }

    const userCredential = await createUserWithEmailAndPassword(auth, email, pass);
    
    // Create the mapping in Firestore
    await setDoc(usernameRef, {
      email,
      uid: userCredential.user.uid,
      username: username
    });

    // Also store user profile
    await setDoc(doc(db, "users", userCredential.user.uid), {
      username,
      email,
      displayName: username,
      createdAt: new Date().toISOString()
    });

    if (typeof window !== "undefined") {
      localStorage.setItem(SESSION_KEY, String(Date.now()));
    }
  };

  const logout = () => {
    if (typeof window !== "undefined") {
      localStorage.removeItem(SESSION_KEY);
    }
    return signOut(auth);
  };

  const resetPassword = async (emailOrUsername: string) => {
    let email = emailOrUsername.trim();
    if (!email.includes("@")) {
      const usernameDoc = await getDoc(doc(db, "usernames", email.toLowerCase()));
      if (!usernameDoc.exists()) {
        throw new Error("Username not found");
      }
      email = usernameDoc.data().email;
    }
    await sendPasswordResetEmail(auth, email);
  };

  const changePassword = async (currentPassword: string, newPassword: string) => {
    if (!user || !user.email) throw new Error("No user logged in");
    
    // Re-authenticate first
    const credential = EmailAuthProvider.credential(user.email, currentPassword);
    await reauthenticateWithCredential(user, credential);
    
    // Then update password
    await updatePassword(user, newPassword);
  };

  const getUserProfile = async (): Promise<UserProfile | null> => {
    if (!user) return null;
    const profileDoc = await getDoc(doc(db, "users", user.uid));
    if (profileDoc.exists()) {
      return profileDoc.data() as UserProfile;
    }
    return null;
  };

  const updateUserProfile = async (data: Partial<UserProfile>) => {
    if (!user) return;
    await updateDoc(doc(db, "users", user.uid), data);
  };

  return (
    <AuthContext.Provider value={{ user, loading, loginByUsername, signUpWithUsername, logout, resetPassword, changePassword, getUserProfile, updateUserProfile }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
