"use client";

import { useState, useEffect } from "react";
import { Minus, Square, X, Download } from "lucide-react";

interface LocalUpdateInfo {
  version: string;
  installerPath: string;
}

declare global {
  interface Window {
    electronAPI?: {
      minimizeWindow: () => void;
      maximizeWindow: () => void;
      closeWindow: () => void;
      isMaximized: () => Promise<boolean>;
      checkLocalUpdate?: () => Promise<LocalUpdateInfo | null>;
      installLocalUpdate?: (installerPath: string) => Promise<{ ok: boolean; error?: string }>;
      onUpdateAvailable?: (callback: (info: LocalUpdateInfo) => void) => () => void;
    };
  }
}

export default function TitleBar() {
  const [isElectron, setIsElectron] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<LocalUpdateInfo | null>(null);
  const [dismissedVersion, setDismissedVersion] = useState<string | null>(null);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    const api = window.electronAPI;
    setIsElectron(!!api);
    if (!api) return;

    api.checkLocalUpdate?.().then((info) => {
      if (info) setUpdateInfo(info);
    });

    const unsubscribe = api.onUpdateAvailable?.((info) => {
      setUpdateInfo(info);
      setDismissedVersion(null);
    });

    return () => {
      unsubscribe?.();
    };
  }, []);

  if (!isElectron) return null;

  const showUpdatePopup = updateInfo && updateInfo.version !== dismissedVersion;

  const handleInstall = async () => {
    if (!updateInfo || installing) return;
    setInstalling(true);
    const res = await window.electronAPI?.installLocalUpdate?.(updateInfo.installerPath);
    if (res && !res.ok) {
      setInstalling(false);
    }
  };

  return (
    <>
    <div
      className="draggable"
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "flex-end",
        height: "32px",
        background: "rgba(5, 5, 12, 0.95)",
        borderBottom: "1px solid var(--border-dim)",
        padding: "0 4px",
        position: "sticky",
        top: 0,
        zIndex: 9999,
        flexShrink: 0,
      }}
    >
      {/* Left side - App branding */}
      <div className="no-drag" style={{ position: "absolute", left: "12px", display: "flex", alignItems: "center", gap: "8px" }}>
        <img src="/icon.png" alt="MYou Prime" style={{ width: "16px", height: "16px", borderRadius: "4px" }} />
        <span style={{ fontSize: "0.7rem", color: "var(--text-muted)", fontWeight: "500", letterSpacing: "0.5px" }}>MYOU PRIME</span>
      </div>

      {/* Right side - Window controls */}
      <div className="no-drag" style={{ display: "flex", alignItems: "center" }}>
        <button
          onClick={() => window.electronAPI?.minimizeWindow()}
          style={{
            background: "transparent",
            border: "none",
            color: "var(--text-muted)",
            cursor: "pointer",
            padding: "6px 14px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            transition: "all 0.15s ease",
          }}
          onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(255,255,255,0.08)"; e.currentTarget.style.color = "white"; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; e.currentTarget.style.color = "var(--text-muted)"; }}
        >
          <Minus size={14} />
        </button>
        <button
          onClick={() => window.electronAPI?.maximizeWindow()}
          style={{
            background: "transparent",
            border: "none",
            color: "var(--text-muted)",
            cursor: "pointer",
            padding: "6px 14px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            transition: "all 0.15s ease",
          }}
          onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(255,255,255,0.08)"; e.currentTarget.style.color = "white"; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; e.currentTarget.style.color = "var(--text-muted)"; }}
        >
          <Square size={12} />
        </button>
        <button
          onClick={() => window.electronAPI?.closeWindow()}
          style={{
            background: "transparent",
            border: "none",
            color: "var(--text-muted)",
            cursor: "pointer",
            padding: "6px 14px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            transition: "all 0.15s ease",
            borderRadius: "0 0 0 0",
          }}
          onMouseEnter={(e) => { e.currentTarget.style.background = "#e81123"; e.currentTarget.style.color = "white"; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; e.currentTarget.style.color = "var(--text-muted)"; }}
        >
          <X size={14} />
        </button>
      </div>
    </div>

    {showUpdatePopup && (
      <div
        className="no-drag"
        style={{
          position: "fixed",
          bottom: "20px",
          right: "20px",
          zIndex: 10000,
          width: "320px",
          background: "rgba(13, 13, 24, 0.96)",
          backdropFilter: "blur(16px)",
          border: "1px solid rgba(99, 102, 241, 0.45)",
          borderRadius: "14px",
          padding: "16px",
          boxShadow: "0 12px 32px rgba(0, 0, 0, 0.55)",
          color: "white",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "8px" }}>
          <div
            style={{
              width: "32px",
              height: "32px",
              borderRadius: "8px",
              background: "rgba(99, 102, 241, 0.18)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "var(--primary)",
              flexShrink: 0,
            }}
          >
            <Download size={16} />
          </div>
          <div>
            <div style={{ fontSize: "0.85rem", fontWeight: 700 }}>
              New Build Ready (v{updateInfo.version})
            </div>
            <div style={{ fontSize: "0.72rem", color: "var(--text-secondary)" }}>
              A newer MYou Prime installer was found.
            </div>
          </div>
        </div>

        <div style={{ display: "flex", gap: "8px", marginTop: "12px" }}>
          <button
            onClick={handleInstall}
            disabled={installing}
            className="btn-primary"
            style={{ flex: 1, padding: "8px 12px", fontSize: "0.75rem", borderRadius: "8px" }}
          >
            {installing ? "Launching..." : "Install & Restart"}
          </button>
          <button
            onClick={() => setDismissedVersion(updateInfo.version)}
            disabled={installing}
            style={{
              padding: "8px 12px",
              fontSize: "0.75rem",
              borderRadius: "8px",
              background: "rgba(255,255,255,0.06)",
              border: "1px solid var(--border-dim)",
              color: "var(--text-secondary)",
              cursor: "pointer",
            }}
          >
            Later
          </button>
        </div>
      </div>
    )}
    </>
  );
}
