"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Home-screen shortcuts made before the Log page point at "/#log": send them there. */
export function ForwardLogHash() {
  const router = useRouter();
  useEffect(() => {
    if (window.location.hash === "#log") router.replace("/log");
  }, [router]);
  return null;
}
