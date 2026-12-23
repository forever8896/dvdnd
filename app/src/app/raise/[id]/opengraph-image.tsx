import { ImageResponse } from "next/og";
import { SITE_DOMAIN } from "@/lib/config";
import { loadRaiseCardData, ogImageCacheControl } from "@/lib/raise-og";

export const runtime = "nodejs";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "dvdnd raise summary card";

export default async function RaiseOpenGraphImage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const card = await loadRaiseCardData(id);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#f3f2f2",
          color: "#201e1d",
          padding: "52px 60px",
          fontFamily: "system-ui, -apple-system, sans-serif",
        }}
      >
        {/* Top bar */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            borderBottom: "2px solid rgba(32, 30, 29, 0.4)",
            paddingBottom: "20px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
            <span style={{ fontSize: "28px", fontWeight: 800, letterSpacing: "-0.02em" }}>
              dvdnd
            </span>
            <span style={{ fontSize: "18px", color: "#5c5959" }}>
              {card.tokenCode}
            </span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <div
              style={{
                border: "2px solid #201e1d",
                padding: "6px 14px",
                fontSize: "16px",
                fontWeight: 700,
                textTransform: "uppercase",
                letterSpacing: "0.04em",
              }}
            >
              {card.exemptionBadge}
            </div>
            <div
              style={{
                backgroundColor: "#e6edf7",
                color: "#2c4f82",
                padding: "8px 14px",
                fontSize: "16px",
                fontWeight: 700,
              }}
            >
              {card.statusLabel}
            </div>
          </div>
        </div>

        {/* Company heading */}
        <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginTop: "24px" }}>
          <div
            style={{
              fontSize: "54px",
              fontWeight: 800,
              lineHeight: 1.08,
              letterSpacing: "-0.025em",
            }}
          >
            {card.companyName}
          </div>
          <div style={{ fontSize: "22px", color: "#5c5959" }}>
            {card.subtitle}
          </div>
        </div>

        {/* Key raise facts grid */}
        <div
          style={{
            display: "flex",
            gap: "24px",
            marginTop: "28px",
            borderTop: "2px solid rgba(32, 30, 29, 0.4)",
            paddingTop: "24px",
          }}
        >
          <div
            style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              backgroundColor: "#eae9e9",
              padding: "18px 22px",
            }}
          >
            <span style={{ fontSize: "14px", color: "#5c5959", textTransform: "uppercase", letterSpacing: "0.06em" }}>
              Fixed share price
            </span>
            <span style={{ fontSize: "30px", fontWeight: 800, marginTop: "6px" }}>
              {card.priceUsdc}
            </span>
          </div>
          <div
            style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              backgroundColor: "#eae9e9",
              padding: "18px 22px",
            }}
          >
            <span style={{ fontSize: "14px", color: "#5c5959", textTransform: "uppercase", letterSpacing: "0.06em" }}>
              Committed profit share
            </span>
            <span style={{ fontSize: "30px", fontWeight: 800, marginTop: "6px" }}>
              {card.profitSharePct}
            </span>
          </div>
          <div
            style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              backgroundColor: "#eae9e9",
              padding: "18px 22px",
            }}
          >
            <span style={{ fontSize: "14px", color: "#5c5959", textTransform: "uppercase", letterSpacing: "0.06em" }}>
              Token code
            </span>
            <span style={{ fontSize: "30px", fontWeight: 800, marginTop: "6px" }}>
              {card.tokenCode}
            </span>
          </div>
        </div>

        {/* Progress bar */}
        <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginTop: "24px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "18px" }}>
            <span style={{ fontWeight: 700 }}>Raised: {card.raisedUsdc}</span>
            <span style={{ color: "#5c5959" }}>
              Min {card.minTargetUsdc} · Max {card.maxTargetUsdc}
            </span>
          </div>
          <div
            style={{
              width: "100%",
              height: "18px",
              backgroundColor: "#dedcdc",
              display: "flex",
              position: "relative",
            }}
          >
            <div
              style={{
                width: `${card.progressPct}%`,
                height: "100%",
                backgroundColor: "#365f96",
              }}
            />
            {card.available && card.minMarkerPct > 0 && card.minMarkerPct < 100 && (
              <div
                style={{
                  position: "absolute",
                  left: `${card.minMarkerPct}%`,
                  top: 0,
                  bottom: 0,
                  width: "3px",
                  backgroundColor: "#201e1d",
                }}
              />
            )}
          </div>
        </div>

        {/* Factual footer */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            fontSize: "15px",
            color: "#6c6868",
            marginTop: "18px",
          }}
        >
          <span>On-chain offering terms on Stellar · Profit distributions depend on audited net profit</span>
          <span>{SITE_DOMAIN}</span>
        </div>
      </div>
    ),
    {
      ...size,
      headers: {
        "Cache-Control": ogImageCacheControl(card.available),
      },
    },
  );
}
