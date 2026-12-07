import type React from "react";

/**
 * Updates CSS spotlight coordinates (--mx, --my) and 3D perspective tilt
 * variables (--rx, --ry) from pointer movement without triggering React re-renders.
 */
export function updateSpotlightVars(
  e: React.PointerEvent<HTMLElement>,
  maxTiltDeg = 3.2
): void {
  const rect = e.currentTarget.getBoundingClientRect();
  const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
  const relY = (e.clientY - rect.top) / Math.max(1, rect.height);
  const clampedX = Math.min(1, Math.max(0, relX));
  const clampedY = Math.min(1, Math.max(0, relY));

  const rx = (0.5 - clampedY) * (maxTiltDeg * 2);
  const ry = (clampedX - 0.5) * (maxTiltDeg * 2);

  e.currentTarget.style.setProperty("--mx", `${(clampedX * 100).toFixed(1)}%`);
  e.currentTarget.style.setProperty("--my", `${(clampedY * 100).toFixed(1)}%`);
  e.currentTarget.style.setProperty("--rx", `${rx.toFixed(2)}deg`);
  e.currentTarget.style.setProperty("--ry", `${ry.toFixed(2)}deg`);
}

/**
 * Resets 3D tilt variables back to rest smoothly when the pointer leaves.
 */
export function resetCardMotionVars(e: React.PointerEvent<HTMLElement>): void {
  e.currentTarget.style.setProperty("--rx", "0deg");
  e.currentTarget.style.setProperty("--ry", "0deg");
}
