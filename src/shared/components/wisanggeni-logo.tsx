import React from "react";
import { cn } from "@/lib/utils";

export interface WisanggeniMarkProps {
  className?: string;
  size?: number;
  variant?: "dark" | "light";
  withFrame?: boolean;
}

/**
 * Monogram Geometris "W" resmi WISANGGENI dengan Simpul Berlian Cyber Cyan (#06B6D4).
 * Mempertahankan clear-space proporsional dan rasio aspek tanpa efek 3D/emboss.
 */
export function WisanggeniMark({
  className,
  size = 48,
  variant = "dark",
  withFrame = false,
}: WisanggeniMarkProps) {
  const height = Math.round((size * 104) / 120);
  const primaryGold = variant === "light" ? "#D97706" : "#F59E0B";
  const depthGold = variant === "light" ? "#B45309" : "#D97706";
  const cyanNode = "#06B6D4";

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={height}
      viewBox="0 0 120 104"
      fill="none"
      role="img"
      aria-label="Logo WISANGGENI"
      className={cn("shrink-0", className)}
    >
      {withFrame && (
        <rect
          x="2"
          y="2"
          width="116"
          height="100"
          rx="14"
          fill="#090D16"
          stroke="#334155"
          strokeWidth="1.5"
        />
      )}
      <path
        d="M46 72 L60 88 L74 72 M52 75 L60 66 L68 75"
        stroke={depthGold}
        strokeWidth="2.8"
        strokeLinejoin="miter"
        strokeMiterlimit="10"
      />
      <path
        d="M60 15 V35 M60 35 L52 44 M60 35 L68 44 M60 66 V87"
        stroke={primaryGold}
        strokeWidth="2.4"
        strokeLinejoin="miter"
        strokeMiterlimit="10"
      />
      <path
        d="M17 30 L27 36 L34 30 M27 36 L40 66 M103 30 L93 36 L86 30 M93 36 L80 66"
        stroke={depthGold}
        strokeWidth="2.2"
        strokeLinejoin="miter"
        strokeMiterlimit="10"
      />
      <path
        d="M15 29 H35 L49 58 L60 87 L71 58 L85 29 H105 L77 89 L60 44 L43 89 L15 29 Z"
        stroke={primaryGold}
        strokeWidth="3.8"
        strokeLinejoin="miter"
        strokeMiterlimit="10"
      />
      <path
        d="M60 11 L49 36 L54 44 M60 11 L71 36 L66 44"
        stroke={primaryGold}
        strokeWidth="3.6"
        strokeLinejoin="miter"
        strokeMiterlimit="10"
      />
      <polygon points="60,47 66.5,56 60,65 53.5,56" fill={cyanNode} />
    </svg>
  );
}

export interface WisanggeniWordmarkProps {
  className?: string;
  showSubtitle?: boolean;
  showTagline?: boolean;
  markSize?: number;
}

/**
 * Lockup penuh WISANGGENI (Monogram W + Logotype Space Grotesk + Kepanjangan & Tagline).
 */
export function WisanggeniWordmark({
  className,
  showSubtitle = true,
  showTagline = true,
  markSize = 72,
}: WisanggeniWordmarkProps) {
  return (
    <div className={cn("flex flex-col items-center text-center", className)}>
      <WisanggeniMark size={markSize} />
      <h1 className="font-display mt-3 text-2xl sm:text-3xl font-bold tracking-[0.15em] text-[#F8FAFC] uppercase">
        WISANGGENI
      </h1>
      {showSubtitle && (
        <p className="mt-1 text-[10px] sm:text-[11px] font-medium tracking-[0.12em] text-[#94A3B8] uppercase">
          Wahana Intelijen Siber, Analisis Graf, &amp; Generasi Navigasi Informasi
        </p>
      )}
      {showTagline && (
        <p className="mt-2 text-xs font-semibold tracking-wide text-[#F59E0B]">
          &ldquo;Menembus Ilusi, Memetakan Fakta&rdquo;
        </p>
      )}
    </div>
  );
}
