import React from "react";
import { Composition } from "remotion";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";

export const Video: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();

  // 3-beat motion helper: anticipation -> action -> settle
  const beatProgress = spring({
    frame: Math.max(0, frame - 24),
    fps,
    config: { damping: 14, stiffness: 130, mass: 0.9 },
  });

  // Alive idle motion (never completely frozen)
  const breathe = Math.sin((frame / fps) * Math.PI * 2.2) * 3;
  const sway = Math.sin((frame / fps) * Math.PI * 1.3) * 1.8;
  const cameraZoom = interpolate(frame, [0, 120], [1.0, 1.07], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const cameraPanX = interpolate(frame, [0, 120], [-18, 14], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // Torch beam flickers subtly and aims toward the python
  const torchPulse = 0.88 + Math.sin((frame / fps) * Math.PI * 6) * 0.06;
  const torchAngle = interpolate(beatProgress, [0, 1], [-8, 4]);

  // Python coil/body subtle wave
  const snakeWave = Math.sin((frame / fps) * Math.PI * 2.6);

  return (
    <AbsoluteFill
      style={{
        width,
        height,
        backgroundColor: "#09211d",
        overflow: "hidden",
        fontFamily: "system-ui, -apple-system, sans-serif",
      }}
    >
      {/* Camera rig */}
      <div
        style={{
          width: "100%",
          height: "100%",
          transform: `scale(${cameraZoom}) translateX(${cameraPanX}px)`,
          transformOrigin: "55% 60%",
        }}
      >
        {/* Steamy Asian jungle backdrop layers (high contrast, CPU-friendly) */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            background:
              "radial-gradient(circle at 65% 32%, #1d5c4d 0%, #0d2e26 52%, #061713 100%)",
          }}
        />

        {/* Distant jungle mist & tree silhouettes */}
        <svg
          viewBox="0 0 1080 1920"
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
        >
          <defs>
            <linearGradient id="mistGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#69d2b0" stopOpacity="0.02" />
              <stop offset="60%" stopColor="#7de3c3" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#081f1a" stopOpacity="0.85" />
            </linearGradient>
            <linearGradient id="torchBeam" x1="0" y1="0.5" x2="1" y2="0.5">
              <stop offset="0%" stopColor="#fff3a1" stopOpacity={0.55 * torchPulse} />
              <stop offset="65%" stopColor="#ffd166" stopOpacity={0.22 * torchPulse} />
              <stop offset="100%" stopColor="#ffd166" stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Back trees */}
          <rect x="90" y="120" width="75" height="1250" rx="28" fill="#10362d" />
          <rect x="860" y="80" width="95" height="1320" rx="34" fill="#0e2f27" />
          <circle cx="140" cy="260" r="220" fill="#174a3e" />
          <circle cx="890" cy="240" r="250" fill="#144237" />

          {/* Steam / mist band */}
          <rect x="0" y="760" width="1080" height="520" fill="url(#mistGrad)" />

          {/* Jungle floor */}
          <path
            d="M0 1160 Q540 1105 1080 1165 L1080 1920 L0 1920 Z"
            fill="#173827"
          />
          <path
            d="M0 1230 Q540 1185 1080 1245 L1080 1920 L0 1920 Z"
            fill="#11291d"
          />

          {/* Fallen branch / log on ground */}
          <path
            d="M520 1245 Q740 1215 990 1255 L985 1305 Q740 1272 515 1295 Z"
            fill="#4a2e1b"
            stroke="#120c08"
            strokeWidth="8"
          />

          {/* Torchlight cone cast from Max toward the python */}
          <g transform={`translate(370, 1085) rotate(${torchAngle})`}>
            <polygon points="0,-18 610,-220 610,235 0,26" fill="url(#torchBeam)" />
          </g>

          {/* Stylized Coiled Reticulated Python (placeholder until .glb is added) */}
          <g
            transform={`translate(715, ${1245 + snakeWave * 5})`}
            stroke="#111111"
            strokeWidth="10"
            strokeLinejoin="round"
            strokeLinecap="round"
          >
            {/* Outer coil */}
            <ellipse
              cx="0"
              cy="45"
              rx="235"
              ry="78"
              fill="#b87b28"
            />
            {/* Inner coil */}
            <ellipse
              cx="15"
              cy="12"
              rx="170"
              ry="56"
              fill="#d49435"
            />
            {/* Geometric reticulated pattern spots */}
            <ellipse cx="-110" cy="48" rx="34" ry="18" fill="#2d2010" stroke="none" />
            <ellipse cx="-25" cy="72" rx="38" ry="20" fill="#2d2010" stroke="none" />
            <ellipse cx="75" cy="65" rx="34" ry="18" fill="#2d2010" stroke="none" />
            <ellipse cx="-45" cy="8" rx="28" ry="14" fill="#2d2010" stroke="none" />
            <ellipse cx="35" cy="-4" rx="26" ry="13" fill="#2d2010" stroke="none" />

            {/* Python head raised slightly */}
            <g transform={`translate(-55, ${-22 + snakeWave * 7}) rotate(-14)`}>
              <path
                d="M-65 -12 Q-10 -46 55 -16 Q75 -4 62 16 Q5 32 -65 14 Z"
                fill="#e0a33e"
              />
              {/* Eye */}
              <circle cx="24" cy="-8" r="8" fill="#ffe66d" stroke="#111" strokeWidth="4" />
              <line x1="24" y1="-15" x2="24" y2="-1" stroke="#111" strokeWidth="3.5" />
            </g>
          </g>

          {/* Bold-outlined 2D Stick Character: Max */}
          <g
            transform={`translate(245, ${890 + breathe}) rotate(${sway})`}
            stroke="#111111"
            strokeWidth="10"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            {/* Legs */}
            <line x1="-18" y1="220" x2="-58" y2="395" strokeWidth="14" />
            <line x1="22" y1="220" x2="64" y2="395" strokeWidth="14" />
            <ellipse cx="-66" cy="402" rx="24" ry="11" fill="#3a2416" strokeWidth="8" />
            <ellipse cx="72" cy="402" rx="24" ry="11" fill="#3a2416" strokeWidth="8" />

            {/* Explorer vest / torso */}
            <path
              d="M-48 82 Q0 70 48 82 L58 225 Q0 238 -58 225 Z"
              fill="#d9a441"
            />
            <line x1="0" y1="84" x2="0" y2="228" strokeWidth="6" />

            {/* Back arm */}
            <path d="M-46 105 Q-95 155 -78 215" fill="none" strokeWidth="13" />

            {/* Head (bold 2D style) */}
            <circle cx="4" cy="10" r="76" fill="#ffffff" />
            {/* Eyes & focused/cautious expression */}
            <circle cx="-12" cy="4" r="9" fill="#111111" stroke="none" />
            <circle cx="34" cy="4" r="9" fill="#111111" stroke="none" />
            <path d="M2 36 Q14 44 26 36" fill="none" strokeWidth="6" />

            {/* Explorer hat */}
            <ellipse cx="4" cy="-54" rx="112" ry="22" fill="#8c5828" />
            <path d="M-54 -56 Q-45 -115 4 -115 Q53 -115 62 -56 Z" fill="#a46932" />
            <line x1="-54" y1="-64" x2="62" y2="-64" stroke="#4a2b10" strokeWidth="10" />

            {/* Front arm holding flashlight */}
            <g transform={`translate(42, 112) rotate(${torchAngle * 0.7})`}>
              <path d="M0 0 Q55 12 96 -14" fill="none" strokeWidth="13" />
              {/* Flashlight */}
              <rect x="92" y="-30" width="54" height="24" rx="6" fill="#374151" />
              <polygon points="146,-34 166,-40 166,2 146,-4" fill="#9ca3af" />
              <circle cx="168" cy="-19" r="10" fill="#fff59d" stroke="none" />
            </g>
          </g>
        </svg>

        {/* Top hook caption */}
        <div
          style={{
            position: "absolute",
            bottom: 240,
            width: "100%",
            textAlign: "center",
            padding: "0 48px",
          }}
        >
          <span
            style={{
              display: "inline-block",
              color: "#ffffff",
              fontSize: 64,
              fontWeight: 900,
              lineHeight: 1.12,
              textShadow:
                "0 6px 0 #000000, -4px -4px 0 #000, 4px -4px 0 #000, -4px 4px 0 #000, 4px 4px 0 #000",
            }}
          >
            Stay perfectly still...
          </span>
        </div>
      </div>
    </AbsoluteFill>
  );
};
export const VideoRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="Wildodepth3D"
        component={Video}
        durationInFrames={120}
        fps={24}
        width={1080}
        height={1920}
      />
    </>
  );
};
