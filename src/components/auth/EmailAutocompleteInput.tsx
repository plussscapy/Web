"use client";

import React, { useId, useMemo, useRef, useState } from "react";
import { EMAIL_SUGGESTION_DOMAINS } from "./types";

interface EmailAutocompleteInputProps {
  id: string;
  name?: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete?: "username" | "email";
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  invalid?: boolean;
  describedBy?: string;
  inputRef?: React.RefObject<HTMLInputElement | null>;
}

export function EmailAutocompleteInput({
  id,
  name = "email",
  value,
  onChange,
  autoComplete = "username",
  placeholder = "输入邮箱地址",
  disabled = false,
  required = true,
  invalid = false,
  describedBy,
  inputRef,
}: EmailAutocompleteInputProps) {
  const listboxId = useId();
  const internalRef = useRef<HTMLInputElement>(null);
  const resolvedRef = inputRef ?? internalRef;
  const [focused, setFocused] = useState(false);
  const [dismissedForValue, setDismissedForValue] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(-1);

  const suggestions = useMemo(() => {
    const trimmed = value.trim();
    if (!trimmed || /\s/.test(trimmed)) return [];

    const atParts = trimmed.split("@");
    if (atParts.length > 2) return [];

    const localPart = atParts[0];
    if (!localPart) return [];

    const domainPart = atParts.length === 2 ? atParts[1].toLowerCase() : "";

    const matches = EMAIL_SUGGESTION_DOMAINS.filter((domain) =>
      domainPart ? domain.startsWith(domainPart) : true
    ).map((domain) => ({
      full: `${localPart}@${domain}`,
      localPart,
      domain,
    }));

    if (
      matches.length === 1 &&
      matches[0].full.toLowerCase() === trimmed.toLowerCase()
    ) {
      return [];
    }

    return matches;
  }, [value]);

  const showSuggestions =
    focused &&
    !disabled &&
    suggestions.length > 0 &&
    dismissedForValue !== value;

  const selectSuggestion = (fullEmail: string) => {
    onChange(fullEmail);
    setDismissedForValue(fullEmail);
    setActiveIndex(-1);
    resolvedRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showSuggestions) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % suggestions.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
    } else if (e.key === "Enter" && activeIndex >= 0 && activeIndex < suggestions.length) {
      e.preventDefault();
      selectSuggestion(suggestions[activeIndex].full);
    } else if (e.key === "Escape") {
      setDismissedForValue(value);
      setActiveIndex(-1);
    }
  };

  return (
    <div className="relative">
      <input
        ref={resolvedRef}
        id={id}
        name={name}
        type="email"
        inputMode="email"
        autoComplete={autoComplete}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        required={required}
        disabled={disabled}
        value={value}
        placeholder={placeholder}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        aria-autocomplete="list"
        aria-expanded={showSuggestions}
        aria-controls={showSuggestions ? listboxId : undefined}
        aria-activedescendant={
          showSuggestions && activeIndex >= 0
            ? `${listboxId}-opt-${activeIndex}`
            : undefined
        }
        onFocus={() => {
          setFocused(true);
          setActiveIndex(-1);
        }}
        onBlur={() => {
          setFocused(false);
          setActiveIndex(-1);
        }}
        onChange={(e) => {
          setDismissedForValue(null);
          setActiveIndex(-1);
          onChange(e.target.value);
        }}
        onKeyDown={handleKeyDown}
        className="w-full h-11 px-3.5 rounded-[12px] border text-[16px] leading-normal outline-none transition-colors duration-200 disabled:opacity-60"
        style={{
          backgroundColor: "var(--subtle)",
          borderColor: invalid ? "var(--danger)" : focused ? "var(--brand)" : "transparent",
          color: "var(--text)",
          caretColor: "var(--brand)",
        }}
      />

      {showSuggestions && (
        <ul
          id={listboxId}
          role="listbox"
          aria-label="常用邮箱后缀建议"
          className="anim-fade-soft absolute left-0 right-0 top-[calc(100%+6px)] z-30 m-0 list-none p-1.5 rounded-[14px] border shadow-lg overflow-hidden"
          style={{
            backgroundColor: "var(--surface)",
            borderColor: "var(--border)",
            boxShadow: "var(--shadow-card-hover)",
          }}
        >
          {suggestions.map((item, idx) => {
            const isHighlighted = idx === activeIndex;
            return (
              <li
                key={item.domain}
                id={`${listboxId}-opt-${idx}`}
                role="option"
                aria-selected={isHighlighted}
              >
                <button
                  type="button"
                  tabIndex={-1}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    selectSuggestion(item.full);
                  }}
                  onClick={() => selectSuggestion(item.full)}
                  className="w-full min-h-[42px] px-3 rounded-[10px] flex items-center justify-between gap-2 text-left text-[14px] cursor-pointer transition-colors"
                  style={{
                    backgroundColor: isHighlighted ? "var(--brand-soft)" : "transparent",
                    color: isHighlighted ? "var(--brand)" : "var(--text)",
                  }}
                >
                  <span className="truncate">
                    <span className="font-medium">{item.localPart}</span>
                    <span style={{ color: isHighlighted ? "var(--brand)" : "var(--muted)" }}>
                      @{item.domain}
                    </span>
                  </span>
                  <span
                    className="shrink-0 text-[11px] font-medium px-1.5 py-0.5 rounded-[6px]"
                    style={{
                      backgroundColor: isHighlighted ? "var(--surface)" : "var(--subtle)",
                      color: isHighlighted ? "var(--brand)" : "var(--muted)",
                    }}
                  >
                    @{item.domain}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
