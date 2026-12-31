import { ImageResponse } from "next/og";

export const alt = "The Fighter Project — Built for fighters. Powered by people.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#050505",
          padding: "56px 64px",
          color: "#F5F5F7",
          position: "relative",
        }}
      >
        {/* Vivid campaign red accent bar */}
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: 10,
            background: "#FF0808",
          }}
        />
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              fontSize: 22,
              fontWeight: 600,
              letterSpacing: -0.4,
            }}
          >
            <div
              style={{
                width: 14,
                height: 14,
                borderRadius: 999,
                background: "#FF0808",
              }}
            />
            The Fighter Project
          </div>
          <div
            style={{
              display: "flex",
              padding: "10px 20px",
              borderRadius: 999,
              border: "1px solid rgba(255,255,255,0.22)",
              background: "rgba(255,255,255,0.08)",
              fontSize: 18,
              color: "#E5E5EA",
            }}
          >
            0% platform commission · India (INR)
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              fontSize: 82,
              fontWeight: 800,
              lineHeight: 0.98,
              letterSpacing: -3.2,
              color: "#FFFFFF",
            }}
          >
            <div>THEIR FIGHT.</div>
            <div style={{ color: "#FF453A" }}>YOUR IMPACT.</div>
          </div>
          <div style={{ fontSize: 28, color: "#C7C7CC", maxWidth: 820, lineHeight: 1.35 }}>
            Sponsor boxing gloves, shoes, headguards, and training gear directly for verified athletes.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            borderTop: "1px solid rgba(255,255,255,0.14)",
            paddingTop: 22,
            fontSize: 20,
            color: "#98989D",
          }}
        >
          <span>Built for fighters. Powered by people.</span>
          <span style={{ color: "#F5F5F7", fontWeight: 600 }}>THE FIGHTER PROJECT.</span>
        </div>
      </div>
    ),
    { ...size },
  );
}
