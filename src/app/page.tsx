"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { SplashScreen } from "@/components/pwa/splash";
import { useStore } from "@/lib/store";

/** The website opens directly to the Admin login (blueprint). */
export default function Home() {
  const { session } = useStore();
  const router = useRouter();
  useEffect(() => {
    if (session.status === "in") router.replace("/dashboard");
    else if (session.status === "out") router.replace("/login");
  }, [session.status, router]);
  return <SplashScreen />;
}
