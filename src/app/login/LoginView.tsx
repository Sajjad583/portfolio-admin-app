"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { AlertTriangle, ArrowRight, Info } from "lucide-react";
import { FcGoogle } from "react-icons/fc";
import { FaGithub } from "react-icons/fa";
import { api } from "@/lib/api";
import { clearCachedUser } from "@/lib/session";
import SaMark from "@/components/SaMark";

type Providers = { google: boolean; github: boolean; configured: boolean };

const ERRORS: Record<string, string> = {
  not_admin: "That account isn't allowed into this admin. Sign in with the owner's email.",
  no_email: "The provider didn't share an email address. Make sure your account has a verified, visible email and try again.",
  invalid_state: "The sign-in link expired or was opened in another tab. Please try again.",
  google_failed: "Google sign-in failed. Please try again.",
  github_failed: "GitHub sign-in failed. Please try again.",
  google_not_configured: "Google sign-in isn't set up on the server yet.",
  github_not_configured: "GitHub sign-in isn't set up on the server yet.",
  github_not_allowed: "This GitHub account isn't allowed into this admin.",
};

export default function LoginView() {
  const params = useSearchParams();
  const code = params.get("error");
  const [providers, setProviders] = useState<Providers | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    // Landing here means signed out (or a fresh OAuth attempt): drop the cached user.
    clearCachedUser();
    api<Providers>("/api/auth/providers", { noRedirect: true })
      .then((p) => alive && setProviders(p))
      .catch((e: Error) => alive && setLoadError(e.message));
    return () => {
      alive = false;
    };
  }, []);

  const errorText = code ? (ERRORS[code] ?? "Sign-in failed. Please try again.") : null;

  return (
    <div className="login">
      <header className="login-head">
        <span className="brand" aria-label="SA."><SaMark /></span>
        <span className="kicker">Private · Admin</span>
      </header>

      <section className="login-card">
        <span className="kicker">Sajjad Ahmad — Portfolio</span>
        <h1>Sign in to the admin.</h1>
        <p>Read contact requests and edit the site&apos;s content. Owner access only.</p>

        {errorText && (
          <div className="notice bad" role="alert">
            <AlertTriangle />
            <span>{errorText}</span>
          </div>
        )}
        {loadError && (
          <div className="notice bad" role="alert">
            <AlertTriangle />
            <span>{loadError}</span>
          </div>
        )}
        {providers && !providers.configured && (
          <div className="notice">
            <Info />
            <span>
              Admin sign-in isn&apos;t configured on the server yet. Set <code>ADMIN_EMAILS</code> and{" "}
              <code>JWT_SECRET</code> in the backend <code>.env</code>, then restart the API.
            </span>
          </div>
        )}

        <div className="login-buttons">
          <OAuthButton
            href="/api/auth/google"
            label="Continue with Google"
            icon={<FcGoogle />}
            enabled={providers ? providers.google && providers.configured : null}
          />
          <OAuthButton
            href="/api/auth/github"
            label="Continue with GitHub"
            icon={<FaGithub />}
            enabled={providers ? providers.github && providers.configured : null}
          />
        </div>
        <span className="note">Session cookie only · no tracking · noindex</span>
      </section>

      <footer className="login-foot">
        <span className="note">© Sajjad Ahmad</span>
        <span className="note">Admin</span>
      </footer>
    </div>
  );
}

function OAuthButton({
  href,
  label,
  icon,
  enabled,
}: {
  href: string;
  label: string;
  icon: React.ReactNode;
  /** null while loading */
  enabled: boolean | null;
}) {
  if (enabled) {
    // Full-page navigation: the OAuth flow sets the httpOnly cookie on this origin.
    return (
      <a className="oauth" href={href}>
        {icon}
        {label}
        <ArrowRight className="arrow" />
      </a>
    );
  }
  return (
    <span className="oauth" aria-disabled="true">
      {icon}
      {label}
      <span className="soon">{enabled === null ? "…" : "Not set up yet"}</span>
    </span>
  );
}
