"use client";

import React from "react";

interface LumenLogoProps {
  size?: "sm" | "md" | "lg";
  showTagline?: boolean;
}

export function LumenLogo({
  size = "md",
  showTagline = true,
}: LumenLogoProps) {
  const iconBox =
    size === "lg"
      ? "h-12 w-12 rounded-2xl"
      : size === "sm"
        ? "h-8 w-8 rounded-xl"
        : "h-10 w-10 rounded-xl";

  const wordmarkSize =
    size === "lg" ? "text-xl" : size === "sm" ? "text-sm" : "text-base";

  return (
    <div className="group inline-flex items-center gap-3">
      <div
        className={`lusion-float relative flex shrink-0 items-center justify-center bg-[#4A1028] text-white shadow-[0_8px_22px_rgba(74,16,40,0.24)] ring-1 ring-[#C58A9F]/35 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105 group-hover:rotate-3 ${iconBox}`}
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 32 32"
          fill="none"
          className="h-6 w-6"
          xmlns="http://www.w3.org/2000/svg"
        >
          {/* Left & Right split book / search halves */}
          <path
            d="M5 9.5C5 8.11929 6.11929 7 7.5 7H14.5V24.5H7.5C6.11929 24.5 5 23.3807 5 22V9.5Z"
            fill="white"
            fillOpacity="0.16"
            stroke="white"
            strokeWidth="1.6"
          />
          <path
            d="M17.5 7H24.5C25.8807 7 27 8.11929 27 9.5V22C27 23.3807 25.8807 24.5 24.5 24.5H17.5V7Z"
            fill="white"
            fillOpacity="0.16"
            stroke="white"
            strokeWidth="1.6"
          />
          {/* Radiant midpoint prism */}
          <path
            d="M16 4.5L18.4 10.6L24.5 13L18.4 15.4L16 21.5L13.6 15.4L7.5 13L13.6 10.6L16 4.5Z"
            fill="#C58A9F"
          />
          <circle cx="16" cy="13" r="2.1" fill="#FFFFFF" />
        </svg>
      </div>

      <div className="leading-tight">
        <span
          className={`block font-bold tracking-tight text-[#202124] ${wordmarkSize}`}
        >
          LUMEN
        </span>
        {showTagline && (
          <span className="block text-[11px] font-medium text-[#747474]">
            Teach, Don&apos;t Tell
          </span>
        )}
      </div>
    </div>
  );
}
