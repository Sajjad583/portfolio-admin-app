"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Inbox as InboxIcon,
  Mail,
  MailOpen,
  RefreshCw,
  Reply,
  Trash2,
} from "lucide-react";
import { api, errorMessage } from "@/lib/api";
import { formatDate, formatInTz, OWNER_TZ, timeAgo } from "@/lib/format";
import type { Message, MessageList, MessageStatus } from "@/lib/types";
import { useAdmin } from "@/components/Shell";
import { useFeedback } from "@/components/Feedback";

const TABS = [
  { key: "inbox", label: "Inbox" },
  { key: "new", label: "Unread" },
  { key: "archived", label: "Archived" },
  { key: "all", label: "All" },
] as const;
type TabKey = (typeof TABS)[number]["key"];

export default function InboxView() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const { unread, refreshUnread } = useAdmin();
  const { toast, confirm } = useFeedback();

  const tabParam = params.get("tab");
  const tab: TabKey = TABS.some((t) => t.key === tabParam) ? (tabParam as TabKey) : "inbox";
  const page = Math.max(1, Number(params.get("p")) || 1);
  const selectedId = params.get("id");

  const [list, setList] = useState<MessageList | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [detail, setDetail] = useState<Message | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const setQuery = useCallback(
    (next: { tab?: TabKey; p?: number; id?: string | null }) => {
      const q = new URLSearchParams(params.toString());
      if (next.tab !== undefined) q.set("tab", next.tab);
      if (next.p !== undefined) {
        if (next.p > 1) q.set("p", String(next.p));
        else q.delete("p");
      }
      if (next.id !== undefined) {
        if (next.id) q.set("id", next.id);
        else q.delete("id");
      }
      const s = q.toString();
      router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false });
    },
    [params, pathname, router],
  );

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  /* List (+ poll every 60s so new requests appear). */
  useEffect(() => {
    let alive = true;
    const load = () =>
      api<MessageList>(`/api/admin/messages?status=${tab}&page=${page}`)
        .then((d) => {
          if (!alive) return;
          setList(d);
          setListError(null);
        })
        .catch((e) => alive && setListError(errorMessage(e)));
    load();
    const t = setInterval(() => {
      load();
      refreshUnread();
    }, 60_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [tab, page, reloadKey, refreshUnread]);

  /* Detail: load the selected message; opening a "new" one marks it read. */
  useEffect(() => {
    if (!selectedId) return;
    let alive = true;
    api<{ item: Message }>(`/api/admin/messages/${selectedId}`)
      .then(async ({ item }) => {
        if (!alive) return;
        setDetail(item);
        setDetailError(null);
        if (item.status === "new") {
          const res = await api<{ item: Message }>(`/api/admin/messages/${item._id}`, {
            method: "PATCH",
            body: { status: "read" },
          });
          if (!alive) return;
          const updated = res?.item ?? { ...item, status: "read" as const };
          setDetail(updated);
          setList((l) =>
            l ? { ...l, items: l.items.map((m) => (m._id === item._id ? { ...m, status: "read" } : m)) } : l,
          );
          refreshUnread();
        }
      })
      .catch((e) => {
        if (!alive) return;
        setDetail(null);
        setDetailError(errorMessage(e));
      });
    return () => {
      alive = false;
    };
  }, [selectedId, refreshUnread]);

  const shown = selectedId && detail?._id === selectedId ? detail : null;

  async function setStatus(m: Message, status: MessageStatus) {
    setBusy(true);
    try {
      const res = await api<{ item: Message }>(`/api/admin/messages/${m._id}`, {
        method: "PATCH",
        body: { status },
      });
      setDetail(res?.item ?? { ...m, status });
      toast(
        status === "archived" ? "Archived." : status === "new" ? "Marked as unread." : "Moved to inbox.",
      );
      refreshUnread();
      reload();
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  }

  async function remove(m: Message) {
    const ok = await confirm({
      title: "Delete this request?",
      body: `The request from ${m.name} will be permanently deleted. This is the only backup of the email — it can't be undone.`,
      confirmLabel: "Delete",
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      await api(`/api/admin/messages/${m._id}`, { method: "DELETE" });
      toast("Request deleted.");
      setDetail(null);
      setQuery({ id: null });
      refreshUnread();
      reload();
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <span className="kicker">Contact requests · email backup</span>
          <h1>Inbox</h1>
          <p>Every request sent through the site&apos;s contact form, kept even when the email fails.</p>
        </div>
        <div className="page-actions">
          <div className="tabs" role="tablist">
            {TABS.map((t) => (
              <button
                key={t.key}
                role="tab"
                aria-selected={tab === t.key}
                className={`tab ${tab === t.key ? "active" : ""}`}
                onClick={() => setQuery({ tab: t.key, p: 1, id: null })}
              >
                {t.label}
                {t.key === "new" && unread > 0 && <span className="badge">{unread}</span>}
              </button>
            ))}
          </div>
          <button className="btn btn-icon" aria-label="Refresh" title="Refresh" onClick={reload}>
            <RefreshCw />
          </button>
        </div>
      </div>

      <div className={`inbox ${selectedId ? "has-detail" : ""}`}>
        <div className="inbox-list">
          <div className="inbox-scroll">
            {listError && (
              <div style={{ padding: 16 }}>
                <div className="error-box">{listError}</div>
              </div>
            )}
            {!list && !listError &&
              Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="msg" style={{ cursor: "default" }}>
                  <span />
                  <span className="skeleton" style={{ height: 40, gridColumn: "2 / -1" }} />
                </div>
              ))}
            {list && list.items.length === 0 && (
              <div className="empty">
                <InboxIcon />
                <div>{tab === "new" ? "Nothing unread." : tab === "archived" ? "No archived requests." : "No requests yet."}</div>
              </div>
            )}
            {list?.items.map((m) => (
              <button
                key={m._id}
                className={`msg ${m.status === "new" ? "unread" : ""} ${selectedId === m._id ? "active" : ""}`}
                onClick={() => setQuery({ id: m._id })}
              >
                <span className={`dot ${m.status === "new" ? "" : "idle"}`} style={m.status === "new" ? undefined : { visibility: "hidden" }} />
                <span className="msg-name">{m.name}</span>
                <span className="msg-time">{timeAgo(m.createdAt)}</span>
                <span className="msg-sub">
                  {[m.meeting?.type, m.company, m.status === "archived" ? "archived" : null]
                    .filter(Boolean)
                    .join(" · ") || m.email}
                </span>
                <span className="msg-snip">{m.message || "—"}</span>
              </button>
            ))}
          </div>
          {list && list.pages > 1 && (
            <div className="pager">
              <button
                className="btn btn-icon"
                aria-label="Previous page"
                disabled={page <= 1}
                onClick={() => setQuery({ p: page - 1 })}
              >
                <ChevronLeft />
              </button>
              <span className="note">
                Page {list.page} / {list.pages} · {list.total}
              </span>
              <button
                className="btn btn-icon"
                aria-label="Next page"
                disabled={page >= list.pages}
                onClick={() => setQuery({ p: page + 1 })}
              >
                <ChevronRight />
              </button>
            </div>
          )}
          {list && list.pages <= 1 && list.total > 0 && (
            <div className="pager">
              <span className="note">{list.total} request{list.total === 1 ? "" : "s"}</span>
            </div>
          )}
        </div>

        <div className="detail">
          {!selectedId && (
            <div className="empty" style={{ margin: "auto" }}>
              <Mail />
              <div>Select a request to read it.</div>
            </div>
          )}
          {selectedId && detailError && !shown && (
            <div style={{ padding: 24, display: "grid", gap: 12 }}>
              <button className="btn btn-ghost btn-sm back" style={{ justifySelf: "start" }} onClick={() => setQuery({ id: null })}>
                <ArrowLeft /> Back
              </button>
              <div className="error-box">{detailError}</div>
            </div>
          )}
          {selectedId && !shown && !detailError && (
            <div style={{ padding: 24, display: "grid", gap: 12 }}>
              <span className="skeleton" style={{ height: 28, width: "50%" }} />
              <span className="skeleton" style={{ height: 120 }} />
            </div>
          )}
          {shown && (
            <MessageDetail
              m={shown}
              busy={busy}
              onBack={() => setQuery({ id: null })}
              onStatus={(s) => setStatus(shown, s)}
              onDelete={() => remove(shown)}
            />
          )}
        </div>
      </div>
    </>
  );
}

function MessageDetail({
  m,
  busy,
  onBack,
  onStatus,
  onDelete,
}: {
  m: Message;
  busy: boolean;
  onBack: () => void;
  onStatus: (s: MessageStatus) => void;
  onDelete: () => void;
}) {
  const mt = m.meeting ?? {};
  const visitorTz = mt.visitorTz || "UTC";
  const replyHref = `mailto:${encodeURIComponent(m.email)}?subject=${encodeURIComponent("Re: Meeting request")}`;
  const website = m.website?.trim();
  const websiteHref = website ? (/^https?:\/\//i.test(website) ? website : `https://${website}`) : null;

  return (
    <>
      <div className="detail-head">
        <button className="btn btn-ghost btn-sm back" style={{ alignSelf: "flex-start" }} onClick={onBack}>
          <ArrowLeft /> All requests
        </button>
        <div className="detail-title">
          <div style={{ minWidth: 0 }}>
            <span className="kicker">
              {m.status === "archived" ? "Archived" : m.status === "new" ? "Unread" : "Read"} · {formatDate(m.createdAt)}
            </span>
            <h2>{m.name}</h2>
            <a className="mail" href={`mailto:${m.email}`}>
              {m.email}
            </a>
          </div>
        </div>
        <div className="actions">
          <a className="btn btn-sm" href={replyHref}>
            <Reply /> Reply
          </a>
          {m.status === "archived" ? (
            <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => onStatus("read")}>
              <ArchiveRestore /> Unarchive
            </button>
          ) : (
            <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => onStatus("archived")}>
              <Archive /> Archive
            </button>
          )}
          {m.status !== "new" && (
            <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => onStatus("new")}>
              <MailOpen /> Mark unread
            </button>
          )}
          <button className="btn btn-danger btn-sm" disabled={busy} onClick={onDelete}>
            <Trash2 /> Delete
          </button>
        </div>
      </div>

      <div className="detail-body">
        <section style={{ display: "grid", gap: 8 }}>
          <span className="kicker">Meeting</span>
          <div className="meeting">
            <div>
              <span className="kicker">Islamabad · {OWNER_TZ}</span>
              <div className="when">{formatInTz(mt.startUtc, OWNER_TZ)}</div>
            </div>
            <div>
              <span className="kicker">Visitor · {visitorTz}</span>
              <div className="when">{formatInTz(mt.startUtc, visitorTz)}</div>
            </div>
            <div className="meeting-meta">
              {mt.type && <span className="tag">{mt.type}</span>}
              {mt.durationMin ? <span className="tag">{mt.durationMin} min</span> : null}
              {mt.format && <span className="tag">{mt.format}</span>}
            </div>
          </div>
        </section>

        <section style={{ display: "grid", gap: 8 }}>
          <span className="kicker">Message</span>
          <div className="message-body">{m.message || <span className="muted">No message.</span>}</div>
        </section>

        <section className="facts">
          <Fact label="Company" value={m.company} />
          <Fact
            label="Website"
            value={
              websiteHref ? (
                <a href={websiteHref} target="_blank" rel="noreferrer noopener">
                  {website}
                </a>
              ) : null
            }
          />
          <Fact label="Budget" value={m.budget} />
          <Fact
            label="Project types"
            value={
              m.projectTypes?.length ? (
                <span className="tags">
                  {m.projectTypes.map((p) => (
                    <span className="tag" key={p}>
                      {p}
                    </span>
                  ))}
                </span>
              ) : null
            }
          />
        </section>

        <section style={{ display: "grid", gap: 8 }}>
          <span className="kicker">Email delivery</span>
          <Delivery mail={m.mail} />
        </section>
      </div>
    </>
  );
}

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="fact">
      <span className="kicker">{label}</span>
      <span className="fact-value">{value || <span className="muted">—</span>}</span>
    </div>
  );
}

function Delivery({ mail }: { mail: Message["mail"] }) {
  const s = mail?.status ?? "pending";
  if (s === "sent") {
    return (
      <div className="delivery">
        <span className="dot ok" />
        <span>Sent ✓{mail?.sentAt ? <span className="muted"> · {formatDate(mail.sentAt)}</span> : null}</span>
      </div>
    );
  }
  if (s === "failed") {
    return (
      <div className="delivery" style={{ alignItems: "flex-start" }}>
        <span className="dot bad" style={{ marginTop: 6 }} />
        <div style={{ display: "grid", gap: 2 }}>
          <span>Email not delivered — this record is the only copy.</span>
          {mail?.error && <span className="err">{mail.error}</span>}
        </div>
      </div>
    );
  }
  if (s === "skipped") {
    return (
      <div className="delivery">
        <span className="dot warn" />
        <span>Skipped — mail not configured on the server.</span>
      </div>
    );
  }
  return (
    <div className="delivery">
      <span className="dot warn" />
      <span>Pending — the email is being sent.</span>
    </div>
  );
}
