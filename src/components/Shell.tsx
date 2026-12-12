"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import {
  ChevronDown,
  ExternalLink,
  ImageIcon,
  Inbox,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  X,
} from "lucide-react";
import SaMark from "@/components/SaMark";
import { api, ApiError } from "@/lib/api";
import { initials } from "@/lib/format";
import { cacheUser, clearCachedUser, readCachedUser } from "@/lib/session";
import type { AdminUser, CollectionSummary, MessageList } from "@/lib/types";
import { FeedbackProvider } from "./Feedback";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3100";

/* Sidebar groups for content collections, in site order. A collection joins the group its "page" starts with
   (e.g. "About / Certifications" goes under About); anything unknown lands in "Other". */
const GROUPS = ["Home", "Work", "Services", "About", "Résumé", "Contact", "Menu / Footer", "All pages"] as const;
const GROUP_LABEL: Record<string, string> = { "All pages": "Site settings" };
const groupOf = (page: string) => GROUPS.find((g) => page === g || page.startsWith(g + " ")) ?? "Other";
const POLL_MS = 60_000;

type AdminCtx = {
  user: AdminUser;
  unread: number;
  collections: CollectionSummary[];
  refreshUnread: () => void;
  refreshCollections: () => void;
};

const Ctx = createContext<AdminCtx | null>(null);

export function useAdmin() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useAdmin must be used inside <Shell>");
  return ctx;
}

/** Auth gate + chrome (sidebar, top bar) for every page except /login. */
export default function Shell({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AdminUser | null>(null);
  const [gateError, setGateError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const cached = readCachedUser();
    const check = cached
      ? Promise.resolve({ user: cached })
      : api<{ user: AdminUser }>("/api/auth/me", { noRedirect: true });
    check
      .then((d) => {
        if (!alive) return;
        cacheUser(d.user);
        setUser(d.user);
      })
      .catch((err: unknown) => {
        if (!alive) return;
        clearCachedUser();
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
          window.location.replace(err.status === 403 ? "/login?error=not_admin" : "/login");
        } else {
          setGateError(err instanceof Error ? err.message : "Could not check your session.");
        }
      });
    return () => {
      alive = false;
    };
  }, []);

  if (!user) {
    return (
      <div className="boot">
        <span className="brand" aria-label="SA."><SaMark /></span>
        {gateError ? (
          <div style={{ display: "grid", gap: 12, justifyItems: "center", maxWidth: 360, textAlign: "center" }}>
            <div className="error-box">{gateError}</div>
            <button className="btn btn-ghost btn-sm" onClick={() => window.location.reload()}>
              Try again
            </button>
          </div>
        ) : (
          <span className="kicker">Checking session…</span>
        )}
      </div>
    );
  }

  return (
    <FeedbackProvider>
      <Chrome user={user}>{children}</Chrome>
    </FeedbackProvider>
  );
}

function Chrome({ user, children }: { user: AdminUser; children: React.ReactNode }) {
  const pathname = usePathname();
  const [unread, setUnread] = useState(0);
  const [collections, setCollections] = useState<CollectionSummary[]>([]);
  const [open, setOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [openedAt, setOpenedAt] = useState(pathname);

  // Close the phone menu whenever the route changes.
  if (openedAt !== pathname) {
    setOpenedAt(pathname);
    setOpen(false);
  }

  const refreshUnread = useCallback(() => {
    api<MessageList>("/api/admin/messages?status=new&page=1")
      .then((d) => setUnread(d.unread ?? d.total ?? 0))
      .catch(() => {});
  }, []);

  const refreshCollections = useCallback(() => {
    api<{ collections: CollectionSummary[] }>("/api/admin/content")
      .then((d) => setCollections(d.collections ?? []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    refreshUnread();
    refreshCollections();
    const t = setInterval(refreshUnread, POLL_MS);
    return () => clearInterval(t);
  }, [refreshUnread, refreshCollections]);

  async function signOut() {
    setSigningOut(true);
    clearCachedUser();
    try {
      await api("/api/auth/logout", { method: "POST", noRedirect: true });
    } catch {
      /* go to /login regardless */
    }
    window.location.replace("/login");
  }

  const is = (href: string) => (href === "/" ? pathname === "/" : pathname === href);
  const section =
    pathname === "/"
      ? "Dashboard"
      : pathname.startsWith("/inbox")
        ? "Inbox"
        : pathname.startsWith("/media")
          ? "Media"
          : "Content";

  return (
    <Ctx.Provider value={{ user, unread, collections, refreshUnread, refreshCollections }}>
      <div className="shell">
        <aside className={`sidebar ${open ? "open" : ""}`}>
          <div className="sidebar-top">
            <Link href="/" className="brand" aria-label="Dashboard">
              <SaMark />
              <span className="brand-tag">
                Portfolio
                <br />
                Admin
              </span>
            </Link>
            <button
              className="btn btn-icon menu-toggle"
              aria-label={open ? "Close menu" : "Open menu"}
              aria-expanded={open}
              onClick={() => setOpen((o) => !o)}
            >
              {open ? <X /> : <Menu />}
            </button>
          </div>
          <nav className="nav" aria-label="Main">
            <Link href="/" className={`nav-link ${is("/") ? "active" : ""}`}>
              <LayoutDashboard /> Dashboard
            </Link>
            <Link href="/inbox" className={`nav-link ${is("/inbox") ? "active" : ""}`}>
              <Inbox /> Inbox
              {unread > 0 && <span className="badge">{unread}</span>}
            </Link>
            <Link href="/content" className={`nav-link ${is("/content") ? "active" : ""}`}>
              <Layers /> Content
            </Link>
            <NavGroups collections={collections} pathname={pathname} />
            <Link href="/media" className={`nav-link ${is("/media") ? "active" : ""}`}>
              <ImageIcon /> Media
            </Link>
          </nav>
          <div className="sidebar-foot">
            <span className="note">Changes go live within seconds.</span>
          </div>
        </aside>

        <div className="main">
          <header className="topbar">
            <div className="topbar-title">
              <span className="kicker">{section}</span>
            </div>
            <div className="topbar-right">
              <div className="user" title={user.email}>
                <Avatar user={user} />
                <div className="user-meta">
                  <span className="user-name">{user.name || user.email}</span>
                  <span className="user-mail">
                    {user.email} · {user.provider}
                  </span>
                </div>
              </div>
              <a className="btn btn-ghost btn-sm" href={SITE_URL} target="_blank" rel="noreferrer">
                <ExternalLink /> <span className="btn-label">View site</span>
              </a>
              <button className="btn btn-sm" onClick={signOut} disabled={signingOut}>
                <LogOut /> <span className="btn-label">{signingOut ? "Signing out…" : "Sign out"}</span>
              </button>
            </div>
          </header>
          <main className="content">{children}</main>
        </div>
      </div>
    </Ctx.Provider>
  );
}

/** Content collections grouped by site page; every group starts closed except the one holding the open page. */
function NavGroups({ collections, pathname }: { collections: CollectionSummary[]; pathname: string }) {
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const groups = [...GROUPS, "Other"]
    .map((name) => ({ name, items: collections.filter((c) => groupOf(c.page) === name) }))
    .filter((g) => g.items.length);
  const activeGroup = groups.find((g) => g.items.some((c) => pathname === `/content/${c.key}`))?.name;

  return (
    <div className="nav-groups">
      {groups.map((g) => {
        const open = openGroups[g.name] ?? g.name === activeGroup;
        const id = `nav-group-${g.name.replace(/[^a-z]/gi, "").toLowerCase()}`;
        return (
          <div key={g.name} className={`nav-fold ${open ? "open" : ""}`}>
            <button
              type="button"
              className="nav-fold-head"
              aria-expanded={open}
              aria-controls={id}
              onClick={() => setOpenGroups((o) => ({ ...o, [g.name]: !open }))}
            >
              <span>{GROUP_LABEL[g.name] ?? g.name}</span>
              <span className="count">{g.items.length}</span>
              <ChevronDown className="chev" aria-hidden="true" />
            </button>
            <div id={id} className="nav-fold-body" hidden={!open}>
              {g.items.map((c) => {
                const href = `/content/${c.key}`;
                return (
                  <Link key={c.key} href={href} className={`nav-link nav-sub ${pathname === href ? "active" : ""}`}>
                    {c.label}
                    <span className="count">{c.count}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Avatar({ user }: { user: AdminUser }) {
  const [broken, setBroken] = useState(false);
  if (user.avatar && !broken) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- remote OAuth avatar, any host
      <img
        className="avatar"
        src={user.avatar}
        alt=""
        referrerPolicy="no-referrer"
        onError={() => setBroken(true)}
      />
    );
  }
  return <span className="avatar">{initials(user.name, user.email)}</span>;
}
