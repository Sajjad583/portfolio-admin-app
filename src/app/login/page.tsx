import type { Metadata } from "next";
import { Suspense } from "react";
import LoginView from "./LoginView";
import SaMark from "@/components/SaMark";

export const metadata: Metadata = { title: "Sign in — Admin — Sajjad Ahmad" };

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="boot"><span className="brand" aria-label="SA."><SaMark /></span></div>}>
      <LoginView />
    </Suspense>
  );
}
