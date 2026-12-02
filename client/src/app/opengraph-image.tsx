import { ImageResponse } from "next/og";
import { SITE_URL } from "@/lib/site";

export const alt =
  "SyncFlow — shared whiteboards, video meetings, and team chat.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        position: "relative",
        background: "#f5f9fc",
        color: "#1b2027",
        fontFamily: "sans-serif",
      }}
    >
      <div
        style={{
          position: "absolute",
          left: 64,
          top: 52,
          display: "flex",
          alignItems: "center",
          gap: 13,
        }}
      >
        <div
          style={{
            width: 40,
            height: 40,
            display: "flex",
            flexWrap: "wrap",
            gap: 5,
            padding: 4,
          }}
        >
          {[0, 1, 2, 3].map((index) => (
            <div
              key={index}
              style={{
                width: 13,
                height: 13,
                border: "2px solid #248ecf",
                borderRadius: 3,
              }}
            />
          ))}
        </div>
        <div style={{ display: "flex", fontSize: 34, fontWeight: 700, letterSpacing: -1 }}>
          SyncFlow<span style={{ color: "#248ecf" }}>.</span>
        </div>
      </div>
      <div
        style={{
          position: "absolute",
          top: 143,
          left: 64,
          display: "flex",
          flexDirection: "column",
          fontSize: 76,
          lineHeight: 1.08,
          fontWeight: 700,
          letterSpacing: -3,
        }}
      >
        <span>Your ideas.</span>
        <span>Your team.</span>
        <span style={{ color: "#248ecf" }}>In sync.</span>
      </div>
      <div
        style={{
          position: "absolute",
          left: 67,
          top: 421,
          width: 510,
          fontSize: 23,
          lineHeight: 1.5,
          color: "#65717d",
        }}
      >
        A shared canvas. A great conversation. A little more connected.
      </div>
      <div
        style={{
          position: "absolute",
          right: 60,
          top: 153,
          width: 465,
          height: 332,
          borderRadius: 25,
          background: "#ffffff",
          border: "1px solid #dce6ee",
          display: "flex",
          transform: "rotate(-3deg)",
          boxShadow: "0 20px 60px #36577422",
        }}
      >
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: "100%",
            height: 47,
            borderBottom: "1px solid #e4ecf2",
            display: "flex",
            alignItems: "center",
            paddingLeft: 19,
            fontSize: 16,
            color: "#52616e",
          }}
        >
          Our next big idea
        </div>
        <div
          style={{
            position: "absolute",
            left: 28,
            top: 82,
            width: 184,
            height: 160,
            padding: 20,
            background: "#f6df97",
            color: "#34342c",
            display: "flex",
            flexDirection: "column",
            transform: "rotate(-5deg)",
          }}
        >
          <span style={{ fontSize: 12, letterSpacing: 2 }}>THE IDEA</span>
          <span style={{ fontSize: 24, lineHeight: 1.2, marginTop: 16 }}>
            Great ideas start here.
          </span>
        </div>
        <div
          style={{
            position: "absolute",
            right: 25,
            top: 97,
            width: 184,
            height: 145,
            padding: 20,
            background: "#c7e7cf",
            color: "#304135",
            display: "flex",
            flexDirection: "column",
            transform: "rotate(6deg)",
          }}
        >
          <span style={{ fontSize: 12, letterSpacing: 2 }}>THE PLAN</span>
          <span style={{ fontSize: 18, marginTop: 16 }}>Think. Sketch.</span>
          <span style={{ fontSize: 18, marginTop: 7 }}>Meet. Create.</span>
        </div>
        <div
          style={{
            position: "absolute",
            bottom: 17,
            left: 18,
            right: 18,
            height: 43,
            borderRadius: 12,
            background: "#edf5fb",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "0 15px",
            fontSize: 14,
            color: "#52616e",
          }}
        >
          <span>Ideas flow better together</span>
          <div
            style={{
              width: 9,
              height: 9,
              borderRadius: 9,
              background: "#248ecf",
            }}
          />
        </div>
      </div>
      <div
        style={{
          position: "absolute",
          bottom: 47,
          left: 67,
          right: 64,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <div style={{ display: "flex", gap: 10 }}>
          {["Whiteboards", "Video meetings", "Team chat"].map((label) => (
            <div
              key={label}
              style={{
                display: "flex",
                padding: "9px 15px",
                background: "#ffffff",
                border: "1px solid #dce6ee",
                borderRadius: 24,
                color: "#52616e",
                fontSize: 16,
              }}
            >
              {label}
            </div>
          ))}
        </div>
        <div style={{ display: "flex", fontSize: 16, color: "#65717d" }}>
          {SITE_URL.hostname}
        </div>
      </div>
    </div>,
    size,
  );
}
