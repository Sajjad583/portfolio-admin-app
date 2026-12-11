import type { Metadata } from "next";
import { Suspense } from "react";
import LoginView from "./LoginView";

export const metadata: Metadata = { title: "Sign in — Admin — Sajjad Ahmad" };

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="boot"><span className="brand">SA.</span></div>}>
      <LoginView />
    </Suspense>
  );
}
