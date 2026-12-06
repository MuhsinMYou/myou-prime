"use client";

import React, { useState, useEffect, useRef } from "react";

interface DescriptionAutocompleteProps {
  value: string;
  onChange: (val: string) => void;
  suggestions?: string[];
  placeholder?: string;
  style?: React.CSSProperties;
  required?: boolean;
}

export default function DescriptionAutocomplete({
  value,
  onChange,
  suggestions = [],
  placeholder,
  style,
  required = false,
}: DescriptionAutocompleteProps) {
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [filteredSuggestions, setFilteredSuggestions] = useState<string[]>([]);
  const [selectedIndex, setSelectedIndex] = useState<number>(-1);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    if (value && value.trim().length > 0) {
      const filtered = suggestions.filter(
        (s) =>
          s.toLowerCase().includes(value.toLowerCase()) &&
          s.toLowerCase() !== value.toLowerCase()
      );
      setFilteredSuggestions(filtered.slice(0, 8));
      setShowSuggestions(filtered.length > 0);
      setSelectedIndex(-1);
    } else {
      setShowSuggestions(false);
      setFilteredSuggestions([]);
      setSelectedIndex(-1);
    }
  }, [value, suggestions]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setShowSuggestions(false);
        setSelectedIndex(-1);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    if (selectedIndex >= 0 && itemRefs.current[selectedIndex]) {
      itemRefs.current[selectedIndex]?.scrollIntoView({
        block: "nearest",
        behavior: "smooth",
      });
    }
  }, [selectedIndex]);

  const selectSuggestion = (suggestion: string) => {
    onChange(suggestion);
    setShowSuggestions(false);
    setSelectedIndex(-1);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showSuggestions || filteredSuggestions.length === 0) {
      if (e.key === "ArrowDown" && filteredSuggestions.length > 0) {
        setShowSuggestions(true);
        setSelectedIndex(0);
        e.preventDefault();
      }
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev < filteredSuggestions.length - 1 ? prev + 1 : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev > 0 ? prev - 1 : filteredSuggestions.length - 1));
    } else if (e.key === "Enter") {
      if (selectedIndex >= 0 && selectedIndex < filteredSuggestions.length) {
        e.preventDefault();
        e.stopPropagation();
        selectSuggestion(filteredSuggestions[selectedIndex]);
      }
    } else if (e.key === "Tab") {
      if (selectedIndex >= 0 && selectedIndex < filteredSuggestions.length) {
        selectSuggestion(filteredSuggestions[selectedIndex]);
      } else {
        setShowSuggestions(false);
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      setShowSuggestions(false);
      setSelectedIndex(-1);
    }
  };

  return (
    <div ref={wrapperRef} style={{ position: "relative", width: "100%" }}>
      <input
        type="text"
        required={required}
        placeholder={placeholder || "Description..."}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKeyDown}
        onFocus={() => {
          if (value && value.trim().length > 0 && filteredSuggestions.length > 0) {
            setShowSuggestions(true);
          }
        }}
        style={style}
      />
      {showSuggestions && (
        <div
          style={{
            position: "absolute",
            top: "100%",
            left: 0,
            right: 0,
            background: "#1a1a2e",
            border: "1px solid rgba(255,255,255,0.1)",
            borderRadius: "8px",
            marginTop: "4px",
            zIndex: 100,
            maxHeight: "200px",
            overflowY: "auto",
            boxShadow: "0 8px 24px rgba(0,0,0,0.4)",
            animation: "fadeIn 0.15s ease",
          }}
        >
          {filteredSuggestions.map((s, i) => {
            const idx = s.toLowerCase().indexOf(value.toLowerCase());
            const before = idx >= 0 ? s.slice(0, idx) : s;
            const match = idx >= 0 ? s.slice(idx, idx + value.length) : "";
            const after = idx >= 0 ? s.slice(idx + value.length) : "";
            const isSelected = i === selectedIndex;

            return (
              <div
                key={i}
                ref={(el) => { itemRefs.current[i] = el; }}
                onClick={() => selectSuggestion(s)}
                onMouseEnter={() => setSelectedIndex(i)}
                style={{
                  padding: "8px 12px",
                  fontSize: "0.8rem",
                  color: isSelected ? "#ffffff" : "var(--text-secondary)",
                  background: isSelected ? "rgba(99, 102, 241, 0.25)" : "transparent",
                  cursor: "pointer",
                  borderBottom:
                    i < filteredSuggestions.length - 1
                      ? "1px solid rgba(255,255,255,0.04)"
                      : "none",
                  transition: "background 0.15s ease, color 0.15s ease",
                }}
              >
                {before}
                <span style={{ color: "var(--primary)", fontWeight: "700" }}>{match}</span>
                {after}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
