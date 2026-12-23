"use client";

import { useEffect, useState } from "react";
import { Check } from "@/components/icons";
import { formatObservedRecords } from "@/lib/dns";

interface DNSCheckResult {
  verified: boolean;
  foundAt?: string;
  seen: string[];
}

export function DNSAutoCheck({
  companyId,
  expectedValue,
  onVerified,
}: {
  companyId: number;
  expectedValue: string;
  onVerified?: () => void;
}) {
  const [autoCheck, setAutoCheck] = useState(false);
  const [checking, setChecking] = useState(false);
  const [lastCheck, setLastCheck] = useState<DNSCheckResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function check() {
    setChecking(true);
    setError(null);
    try {
      const res = await fetch(`/api/kyb/dns?companyId=${companyId}`, { cache: "no-store" });
      if (!res.ok) {
        setError("DNS lookup failed");
        return;
      }
      const data = await res.json();
      setLastCheck(data.check || { verified: false, seen: [] });
      
      // Notify parent if verified
      if (data.check?.verified && onVerified) {
        onVerified();
        setAutoCheck(false); // Stop polling once verified
      }
    } catch {
      setError("Network error");
    } finally {
      setChecking(false);
    }
  }

  // Auto-check polling every 15s
  useEffect(() => {
    if (!autoCheck) return;
    
    // Check immediately when enabled
    void check();
    
    const interval = setInterval(() => {
      void check();
    }, 15000); // 15 seconds
    
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoCheck, companyId]);

  const formatted = lastCheck ? formatObservedRecords(lastCheck) : null;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {/* Auto-check toggle */}
      <label
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          cursor: "pointer",
          userSelect: "none",
        }}
      >
        <input
          type="checkbox"
          checked={autoCheck}
          onChange={(e) => setAutoCheck(e.target.checked)}
          style={{ width: 16, height: 16, cursor: "pointer" }}
        />
        <span style={{ fontSize: 13 }}>
          Auto-check every 15s
        </span>
      </label>

      {/* Manual check button */}
      {!autoCheck && (
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={check}
          disabled={checking}
          style={{ alignSelf: "flex-start" }}
        >
          {checking ? "Checking DNS…" : "Check DNS now"}
        </button>
      )}

      {/* Live status feedback */}
      {formatted && (
        <div
          role="status"
          aria-live="polite"
          aria-atomic="true"
          style={{
            background: "var(--surface)",
            padding: 12,
            borderRadius: 4,
            borderLeft: `3px solid ${
              formatted.status === "verified"
                ? "var(--green)"
                : formatted.status === "wrong-record"
                  ? "var(--amber)"
                  : "var(--muted)"
            }`,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
            {formatted.status === "verified" ? (
              <>
                <span style={{ color: "var(--green)" }}>
                  <Check size={16} strokeWidth={3} />
                </span>
                <strong style={{ color: "var(--green)" }}>Verified!</strong>
              </>
            ) : checking ? (
              <>
                <i className="spinner" aria-hidden="true" style={{ width: 14, height: 14 }} />
                <strong>Checking…</strong>
              </>
            ) : (
              <strong>
                {formatted.status === "wrong-record" ? "Wrong record found" : "Not found yet"}
              </strong>
            )}
          </div>

          <div className="small" style={{ color: "var(--muted)" }}>
            {formatted.message}
          </div>

          {/* Show observed vs expected */}
          {formatted.details && formatted.details.length > 0 && (
            <div
              style={{
                marginTop: 10,
                padding: 10,
                background: "var(--bg)",
                borderRadius: 2,
                fontSize: 12,
              }}
            >
              <div style={{ fontWeight: 600, marginBottom: 4, color: "var(--text)" }}>
                Found:
              </div>
              {formatted.details.map((detail, i) => (
                <div
                  key={i}
                  className="mono"
                  style={{
                    color: "var(--muted)",
                    fontSize: 11,
                    overflowWrap: "anywhere",
                    marginTop: 2,
                  }}
                >
                  {detail}
                </div>
              ))}
              <div
                style={{
                  marginTop: 8,
                  fontWeight: 600,
                  color: "var(--text)",
                  marginBottom: 4,
                }}
              >
                Expected:
              </div>
              <div
                className="mono"
                style={{
                  color: "var(--text)",
                  fontSize: 11,
                  overflowWrap: "anywhere",
                }}
              >
                dvdnd-verify={expectedValue}
              </div>
              <div className="small" style={{ marginTop: 6, color: "var(--amber)" }}>
                <strong>Tip:</strong> Check for typos, quotes, or wrong company ID/wallet address.
              </div>
            </div>
          )}
        </div>
      )}

      {/* Error message */}
      {error && (
        <div
          role="alert"
          style={{
            background: "var(--surface)",
            padding: 10,
            borderRadius: 4,
            borderLeft: "3px solid var(--red)",
            fontSize: 13,
            color: "var(--red)",
          }}
        >
          {error}
        </div>
      )}

      {/* Polling indicator */}
      {autoCheck && !checking && (
        <div className="small" style={{ color: "var(--muted)" }}>
          Next check in {Math.ceil(15 - ((Date.now() / 1000) % 15))}s…
        </div>
      )}
    </div>
  );
}
