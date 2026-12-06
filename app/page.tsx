"use client";

import { useState, useEffect } from "react";
import { useAuth } from "@/lib/AuthContext";
import { useRouter } from "next/navigation";
import { LogIn, User, Lock, TrendingUp, Mail, Eye, EyeOff, ArrowLeft, CheckCircle } from "lucide-react";

export default function Home() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [isSignup, setIsSignup] = useState(false);
  const [email, setEmail] = useState("");
  const [isForgot, setIsForgot] = useState(false);
  const [forgotInput, setForgotInput] = useState("");
  const [forgotSuccess, setForgotSuccess] = useState(false);

  const { loginByUsername, signUpWithUsername, resetPassword, user, loading: authLoading } = useAuth();
  const router = useRouter();

  // Redirect if already logged in
  useEffect(() => {
    if (!authLoading && user) {
      router.push("/dashboard");
    }
  }, [user, authLoading, router]);

  if (authLoading || user) {
    return (
      <div className="flex-center" style={{ minHeight: "100vh" }}>
        <div
          style={{ width: "40px", height: "40px", border: "4px solid var(--border-dim)", borderTopColor: "var(--primary)", borderRadius: "50%", animation: "spin 1s linear infinite" }}
        />
      </div>
    );
  }

  const mapAuthError = (err: any): string => {
    const message = err?.message || "";
    const code = err?.code || "";

    if (code === "auth/email-already-in-use" || message.includes("auth/email-already-in-use")) {
      return "This email address is already in use by another account.";
    }
    if (code === "auth/invalid-email" || message.includes("auth/invalid-email")) {
      return "Please enter a valid email address.";
    }
    if (code === "auth/weak-password" || message.includes("auth/weak-password")) {
      return "The password must be at least 6 characters long.";
    }
    if (
      code === "auth/wrong-password" ||
      message.includes("auth/wrong-password") ||
      code === "auth/invalid-credential" ||
      message.includes("auth/invalid-credential")
    ) {
      return "Invalid username or password.";
    }
    if (message === "Username not found") {
      return isForgot ? "Username not found." : "Invalid username or password.";
    }
    if (code === "auth/user-disabled" || message.includes("auth/user-disabled")) {
      return "This account has been disabled. Please contact support.";
    }
    if (code === "auth/user-not-found" || message.includes("auth/user-not-found")) {
      return isForgot ? "No user found with this email." : "Invalid username or password.";
    }
    if (message === "Username already taken") {
      return "This username is already taken. Please choose another one.";
    }
    
    // Clean up generic firebase errors if any slip through
    if (message.startsWith("Firebase: ")) {
      return message.replace("Firebase: ", "").replace(/\(auth\/.*\)\.?/, "").trim();
    }
    return message || "An unexpected error occurred. Please try again.";
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      if (isSignup) {
        await signUpWithUsername(username, email, password);
      } else {
        await loginByUsername(username, password);
      }
      router.push("/dashboard");
    } catch (err: any) {
      setError(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    setForgotSuccess(false);
    try {
      await resetPassword(forgotInput);
      setForgotSuccess(true);
      setForgotInput("");
    } catch (err: any) {
      setError(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex-center" style={{ minHeight: "100vh", background: "var(--bg-dark)" }}>
      <div
        className="glass-card fade-in"
        style={{ width: "100%", maxWidth: "420px", padding: "2.5rem" }}
      >
        {/* Logo */}
        <div style={{ textAlign: "center", marginBottom: "2rem" }}>
          <img src="/icon.png" alt="MYou Prime Logo" style={{ width: "64px", height: "64px", borderRadius: "18px", margin: "0 auto 1rem", objectFit: "cover", display: "block" }} />
          <h1 style={{ fontSize: "1.5rem", fontWeight: "800" }}>MYou<span className="gradient-text">Prime</span></h1>
          <p style={{ color: "var(--text-muted)", fontSize: "0.85rem", marginTop: "0.25rem" }}>
            {isForgot ? "Reset your password" : isSignup ? "Create your account" : "Sign in to continue"}
          </p>
        </div>

        {isForgot ? (
          <form onSubmit={handleForgotSubmit} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
            {error && (
              <div style={{ padding: "10px 14px", borderRadius: "10px", background: "rgba(244, 63, 94, 0.1)", border: "1px solid rgba(244, 63, 94, 0.2)", color: "var(--accent)", fontSize: "0.8rem" }}>
                {error}
              </div>
            )}

            {forgotSuccess ? (
              <div style={{ display: "flex", flexDirection: "column", gap: "1rem", alignItems: "center", textAlign: "center", padding: "0.5rem 0" }}>
                <CheckCircle size={48} style={{ color: "#10b981", filter: "drop-shadow(0 0 8px rgba(16, 185, 129, 0.3))", marginBottom: "0.5rem" }} />
                <div style={{ color: "#10b981", fontWeight: "600", fontSize: "0.95rem" }}>Reset Email Sent!</div>
                <p style={{ color: "var(--text-muted)", fontSize: "0.8rem", lineHeight: "1.4" }}>
                  We've sent a password reset link to your email. Please check your inbox and follow the instructions to reset your password.
                </p>
                <button
                  type="button"
                  onClick={() => { setIsForgot(false); setForgotSuccess(false); setError(""); }}
                  className="btn-primary"
                  style={{ width: "100%", marginTop: "1rem", padding: "12px" }}
                >
                  Back to Sign In
                </button>
              </div>
            ) : (
              <>
                <p style={{ color: "var(--text-secondary)", fontSize: "0.8rem", lineHeight: "1.4", marginBottom: "0.5rem" }}>
                  Enter your registered username or email address, and we'll send you a link to reset your password.
                </p>
                <div style={{ position: "relative" }}>
                  <User size={16} style={{ position: "absolute", left: "12px", top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }} />
                  <input
                    type="text"
                    placeholder="Username or Email"
                    required
                    value={forgotInput}
                    onChange={(e) => setForgotInput(e.target.value)}
                    style={{ width: "100%", padding: "12px 12px 12px 38px", borderRadius: "10px", background: "rgba(255,255,255,0.05)", border: "1px solid var(--border-dim)", color: "white", fontSize: "0.9rem", outline: "none" }}
                  />
                </div>
                
                <button type="submit" disabled={loading} className="btn-primary" style={{ marginTop: "0.5rem", padding: "12px" }}>
                  {loading ? "Sending link..." : "Send Reset Link"}
                </button>

                <button
                  type="button"
                  onClick={() => { setIsForgot(false); setError(""); }}
                  style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "6px", background: "none", border: "none", color: "var(--text-muted)", fontSize: "0.8rem", cursor: "pointer", marginTop: "0.5rem", fontWeight: "500" }}
                >
                  <ArrowLeft size={14} /> Back to Sign In
                </button>
              </>
            )}
          </form>
        ) : (
          <>
            <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
              {error && (
                <div style={{ padding: "10px 14px", borderRadius: "10px", background: "rgba(244, 63, 94, 0.1)", border: "1px solid rgba(244, 63, 94, 0.2)", color: "var(--accent)", fontSize: "0.8rem" }}>
                  {error}
                </div>
              )}

              <div style={{ position: "relative" }}>
                <User size={16} style={{ position: "absolute", left: "12px", top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }} />
                <input
                  type="text"
                  placeholder="Username"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  style={{ width: "100%", padding: "12px 12px 12px 38px", borderRadius: "10px", background: "rgba(255,255,255,0.05)", border: "1px solid var(--border-dim)", color: "white", fontSize: "0.9rem", outline: "none" }}
                />
              </div>

              {isSignup && (
                <div style={{ position: "relative" }}>
                  <Mail size={16} style={{ position: "absolute", left: "12px", top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }} />
                  <input
                    type="email"
                    placeholder="Email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    style={{ width: "100%", padding: "12px 12px 12px 38px", borderRadius: "10px", background: "rgba(255,255,255,0.05)", border: "1px solid var(--border-dim)", color: "white", fontSize: "0.9rem", outline: "none" }}
                  />
                </div>
              )}

              <div style={{ position: "relative" }}>
                <Lock size={16} style={{ position: "absolute", left: "12px", top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }} />
                <input
                  type={showPassword ? "text" : "password"}
                  placeholder="Password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  style={{ width: "100%", padding: "12px 38px 12px 38px", borderRadius: "10px", background: "rgba(255,255,255,0.05)", border: "1px solid var(--border-dim)", color: "white", fontSize: "0.9rem", outline: "none" }}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  style={{ position: "absolute", right: "12px", top: "50%", transform: "translateY(-50%)", background: "none", border: "none", color: "var(--text-muted)", cursor: "pointer", padding: "4px" }}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>

              {!isSignup && (
                <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "-4px" }}>
                  <button
                    type="button"
                    onClick={() => { setIsForgot(true); setError(""); setForgotSuccess(false); setForgotInput(""); }}
                    style={{ background: "none", border: "none", color: "var(--primary)", fontSize: "0.8rem", cursor: "pointer", fontWeight: "500" }}
                  >
                    Forgot Password?
                  </button>
                </div>
              )}

              <button type="submit" disabled={loading} className="btn-primary" style={{ marginTop: "0.5rem", padding: "12px" }}>
                {loading ? (isSignup ? "Creating..." : "Signing in...") : (isSignup ? "Create Account" : "Sign In")}
              </button>
            </form>

            <p style={{ textAlign: "center", marginTop: "1.5rem", color: "var(--text-muted)", fontSize: "0.8rem" }}>
              {isSignup ? "Already have an account?" : "Don't have an account?"}{" "}
              <button
                onClick={() => { setIsSignup(!isSignup); setError(""); }}
                style={{ background: "none", border: "none", color: "var(--primary)", fontWeight: "600", cursor: "pointer", fontSize: "0.8rem" }}
              >
                {isSignup ? "Sign In" : "Sign Up"}
              </button>
            </p>
          </>
        )}
      </div>
    </div>
  );
}
