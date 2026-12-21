"use client";

import { startTour } from "./GuidedTour";

/** Begins the guided walk through the app at its first stop. */
export function StartTourButton({ className = "btn btn-primary", children = "Take the tour" }: { className?: string; children?: React.ReactNode }) {
  return (
    <button type="button" className={className} onClick={startTour}>
      {children}
    </button>
  );
}
