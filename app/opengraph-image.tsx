import { ImageResponse } from "next/og";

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
          padding: "68px 76px",
          background:
            "radial-gradient(circle at 85% 20%, rgba(147, 51, 234, 0.24), transparent 45%), #09090b",
          color: "#fafafa",
          fontFamily: "sans-serif",
        }}
      >
        {/* Horný badge Zero logs */}
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              padding: "10px 18px",
              borderRadius: 999,
              border: "1px solid rgba(168, 85, 247, 0.45)",
              background: "rgba(147, 51, 234, 0.14)",
              color: "#e9d5ff",
              fontSize: 22,
              fontWeight: 600,
            }}
          >
            <span
              style={{
                display: "flex",
                width: 10,
                height: 10,
                borderRadius: 999,
                background: "#a855f7",
              }}
            />
            Zero logs
          </div>
        </div>

        {/* Hlavný obsah + fialová bublina */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 40,
          }}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 18,
            }}
          >
            <div
              style={{
                display: "flex",
                fontSize: 78,
                fontWeight: 900,
                letterSpacing: -3,
                lineHeight: 1.05,
              }}
            >
              unlogged<span style={{ color: "#a855f7" }}>.site</span>
            </div>
            <div
              style={{
                display: "flex",
                fontSize: 32,
                color: "#a1a1aa",
                maxWidth: 700,
                lineHeight: 1.35,
              }}
            >
              Ephemeral 1-on-1 text chat that disappears the moment you leave.
            </div>
          </div>

          {/* Fialová bublina */}
          <div
            style={{
              width: 176,
              height: 176,
              borderRadius: 44,
              background: "linear-gradient(135deg, #a855f7 0%, #7e22ce 100%)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              boxShadow: "0 24px 60px rgba(147, 51, 234, 0.35)",
              flexShrink: 0,
            }}
          >
            <svg
              width="96"
              height="96"
              viewBox="0 0 64 64"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M18 22h28a4 4 0 0 1 4 4v14a4 4 0 0 1-4 4H29l-9 7v-7h-2a4 4 0 0 1-4-4V26a4 4 0 0 1 4-4Z"
                fill="#ffffff"
              />
            </svg>
          </div>
        </div>

        {/* Pätička */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            fontSize: 22,
            color: "#71717a",
          }}
        >
          <span>No accounts · No nicknames</span>
          <span>@tomino.dev</span>
        </div>
      </div>
    ),
    size
  );
}