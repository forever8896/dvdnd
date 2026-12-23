"use client";

import { useState } from "react";
import { Check } from "@/components/icons";
import type { DNSProvider } from "@/lib/dns";
import { getDNSInstructions, DNS_PROVIDERS } from "@/lib/dns";

const PROVIDERS: DNSProvider[] = ["cloudflare", "ovh", "namecheap", "route53", "generic"];

export function DNSProviderHelper({
  domain,
  companyId,
  owner,
}: {
  domain: string;
  companyId: number;
  owner: string;
}) {
  const [selectedProvider, setSelectedProvider] = useState<DNSProvider>("generic");
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const instructions = getDNSInstructions(domain, companyId, owner, selectedProvider);

  async function copy(text: string, field: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 1500);
    } catch {
      /* value stays selectable */
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {/* Provider tabs */}
      <div
        role="tablist"
        aria-label="DNS Provider"
        style={{
          display: "flex",
          gap: 4,
          borderBottom: "1px solid var(--hair)",
          overflowX: "auto",
        }}
      >
        {PROVIDERS.map((provider) => (
          <button
            key={provider}
            type="button"
            role="tab"
            aria-selected={provider === selectedProvider}
            aria-controls="dns-instructions"
            id={`dns-tab-${provider}`}
            tabIndex={provider === selectedProvider ? 0 : -1}
            onClick={() => setSelectedProvider(provider)}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight") {
                const idx = PROVIDERS.indexOf(provider);
                const next = PROVIDERS[(idx + 1) % PROVIDERS.length]!;
                setSelectedProvider(next);
                document.getElementById(`dns-tab-${next}`)?.focus();
              } else if (e.key === "ArrowLeft") {
                const idx = PROVIDERS.indexOf(provider);
                const prev = PROVIDERS[(idx - 1 + PROVIDERS.length) % PROVIDERS.length]!;
                setSelectedProvider(prev);
                document.getElementById(`dns-tab-${prev}`)?.focus();
              }
            }}
            style={{
              font: `${provider === selectedProvider ? 600 : 400} 13px var(--font-sans)`,
              background: "none",
              border: 0,
              padding: "8px 12px",
              marginBottom: -1,
              borderBottom: `2px solid ${provider === selectedProvider ? "var(--accent)" : "transparent"}`,
              color: provider === selectedProvider ? "var(--text)" : "var(--muted)",
              cursor: "pointer",
              whiteSpace: "nowrap",
            }}
          >
            {DNS_PROVIDERS[provider].name}
          </button>
        ))}
      </div>

      {/* Instructions panel */}
      <div
        id="dns-instructions"
        role="tabpanel"
        aria-labelledby={`dns-tab-${selectedProvider}`}
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 10,
        }}
      >
        {instructions.config.notes && (
          <p className="small" style={{ margin: 0, color: "var(--muted)" }}>
            {instructions.config.notes}
          </p>
        )}

        {/* DNS record fields */}
        <div
          style={{
            background: "var(--surface)",
            padding: 14,
            display: "grid",
            gridTemplateColumns: "auto 1fr auto",
            rowGap: 10,
            columnGap: 12,
            alignItems: "start",
            fontSize: 13,
          }}
        >
          {/* Host/Name field */}
          <span className="label" style={{ paddingTop: 6 }}>
            Host
          </span>
          <div style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
            <span
              className="mono"
              style={{
                overflowWrap: "anywhere",
                userSelect: "all",
                padding: "4px 8px",
                background: "var(--bg)",
                borderRadius: 2,
              }}
            >
              {instructions.host}
            </span>
            {selectedProvider === "generic" && (
              <span className="small" style={{ color: "var(--muted)" }}>
                or @ for {domain} apex
              </span>
            )}
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => copy(instructions.host, "host")}
            aria-label="Copy host value"
          >
            {copiedField === "host" ? (
              <>
                <Check size={14} /> Copied
              </>
            ) : (
              "Copy"
            )}
          </button>

          {/* Type field */}
          <span className="label" style={{ paddingTop: 6 }}>
            Type
          </span>
          <span
            className="mono"
            style={{
              padding: "4px 8px",
              background: "var(--bg)",
              borderRadius: 2,
            }}
          >
            TXT
          </span>
          <div />

          {/* Value field */}
          <span className="label" style={{ paddingTop: 6 }}>
            Value
          </span>
          <div style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
            <span
              className="mono"
              style={{
                overflowWrap: "anywhere",
                userSelect: "all",
                padding: "4px 8px",
                background: "var(--bg)",
                borderRadius: 2,
                fontSize: 12,
              }}
            >
              {instructions.value}
            </span>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => copy(instructions.value, "value")}
            aria-label="Copy value"
          >
            {copiedField === "value" ? (
              <>
                <Check size={14} /> Copied
              </>
            ) : (
              "Copy"
            )}
          </button>
        </div>

        {/* Alternative apex notation for subdomain providers */}
        {instructions.config.hostFormat === "subdomain" && (
          <div
            style={{
              background: "var(--surface)",
              padding: 10,
              fontSize: 12,
              color: "var(--muted)",
              borderLeft: "2px solid var(--hair)",
            }}
          >
            <strong>Alternative:</strong> To add the record on <span className="mono">{domain}</span> itself (apex),
            use <span className="mono">@</span> as Host instead of <span className="mono">_dvdnd</span>.
          </div>
        )}
      </div>
    </div>
  );
}
