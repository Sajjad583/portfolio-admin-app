"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, CalendarDays, Inbox, Layers, MailWarning, MessageSquare, Sparkles } from "lucide-react";
import { api, errorMessage } from "@/lib/api";
import { timeAgo } from "@/lib/format";
import type { Stats } from "@/lib/types";
import { useAdmin } from "@/components/Shell";

export default function DashboardPage() {
  const { user, collections } = useAdmin();
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const load = () =>
      api<Stats>("/api/admin/stats")
        .then((s) => alive && setStats(s))
        .catch((e) => alive && setError(errorMessage(e)));
    load();
    const t = setInterval(load, 60_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);

  const first = (user.name || "").split(" ")[0];
  const tiles = [
    { label: "Unread", value: stats?.unread, icon: <Sparkles />, href: "/inbox?tab=new" },
    { label: "Total requests", value: stats?.total, icon: <Inbox />, href: "/inbox?tab=all" },
    { label: "Last 30 days", value: stats?.last30, icon: <CalendarDays />, href: "/inbox" },
    {
      label: "Emails not delivered",
      value: stats?.mailFailed,
      icon: <MailWarning />,
      href: "/inbox?tab=all",
      alert: (stats?.mailFailed ?? 0) > 0,
    },
    { label: "Content items", value: stats?.content, icon: <Layers />, href: "/content" },
  ];

  return (
    <>
      <div className="page-head">
        <div>
          <span className="kicker">Overview</span>
          <h1>{first ? `Hello, ${first}.` : "Dashboard"}</h1>
          <p>Contact requests and site content at a glance.</p>
        </div>
      </div>

      {error && (
        <div className="error-box" style={{ marginBottom: 24 }}>
          {error}
        </div>
      )}

      <div className="stats">
        {tiles.map((t) => (
          <Link key={t.label} href={t.href} className="stat">
            <div className="stat-top">
              <span className="kicker">{t.label}</span>
              {t.icon}
            </div>
            {t.value === undefined ? (
              <span className="skeleton" style={{ width: 56, height: 34, marginTop: "auto" }} />
            ) : (
              <span className={`stat-value ${t.alert ? "alert" : ""}`}>{t.value}</span>
            )}
          </Link>
        ))}
      </div>

      <div className="dash-grid">
        <section>
          <div className="section-head">
            <h2>Latest requests</h2>
            <Link href="/inbox" className="link-arrow">
              Open inbox <ArrowRight />
            </Link>
          </div>
          <div className="rows">
            {!stats && !error &&
              Array.from({ length: 3 }).map((_, i) => (
                <div className="row" key={i}>
                  <span />
                  <span className="skeleton" style={{ height: 32 }} />
                  <span />
                </div>
              ))}
            {stats && stats.latest.length === 0 && (
              <div className="empty">
                <MessageSquare />
                <div>No contact requests yet.</div>
              </div>
            )}
            {stats?.latest.slice(0, 5).map((m) => (
              <Link
                key={m._id}
                href={`/inbox?tab=all&id=${m._id}`}
                className={`row ${m.status === "new" ? "unread" : ""}`}
              >
                <span className={`dot ${m.status === "new" ? "" : "idle"}`} />
                <div className="row-main">
                  <div className="row-title">
                    {m.name}
                    {m.company ? <span className="muted"> · {m.company}</span> : null}
                  </div>
                  <div className="row-sub">{m.message || m.meeting?.type || m.email}</div>
                </div>
                <span className="row-meta">{timeAgo(m.createdAt)}</span>
              </Link>
            ))}
          </div>
        </section>

        <section>
          <div className="section-head">
            <h2>Content</h2>
            <Link href="/content" className="link-arrow">
              All <ArrowRight />
            </Link>
          </div>
          <div className="rows quick">
            {collections.length === 0 && <div className="empty">Loading collections…</div>}
            {collections.map((c) => (
              <Link key={c.key} href={`/content/${c.key}`}>
                <span>{c.label}</span>
                <span className="row-meta">{c.count}</span>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
