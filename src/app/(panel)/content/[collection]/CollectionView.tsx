"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ArrowDown, ArrowUp, FileText, Pencil, Plus, Trash2 } from "lucide-react";
import { api, errorMessage } from "@/lib/api";
import { itemSubtitle, itemTitle } from "@/lib/format";
import type { CollectionDetail, ContentItem, JsonObject } from "@/lib/types";
import { useAdmin } from "@/components/Shell";
import { useFeedback } from "@/components/Feedback";
import ItemEditor, { type EditorTarget } from "@/components/ItemEditor";

export default function CollectionView() {
  const { collection } = useParams<{ collection: string }>();
  const { refreshCollections } = useAdmin();
  const { toast, confirm } = useFeedback();

  const [detail, setDetail] = useState<CollectionDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editing, setEditing] = useState<EditorTarget | null>(null);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    let alive = true;
    api<CollectionDetail>(`/api/admin/content/${encodeURIComponent(collection)}`)
      .then((d) => {
        if (!alive) return;
        setDetail({ ...d, items: [...d.items].sort((a, b) => a.order - b.order) });
        setError(null);
      })
      .catch((e) => alive && setError(errorMessage(e)));
    return () => {
      alive = false;
    };
  }, [collection, reloadKey]);

  const items = detail?.items ?? [];

  async function togglePublished(item: ContentItem) {
    setBusyId(item.id);
    try {
      const res = await api<{ item: ContentItem }>(
        `/api/admin/content/${collection}/${item.id}`,
        { method: "PATCH", body: { published: !item.published } },
      );
      setDetail((d) =>
        d
          ? {
              ...d,
              items: d.items.map((x) =>
                x.id === item.id ? (res?.item ?? { ...x, published: !item.published }) : x,
              ),
            }
          : d,
      );
      toast(item.published ? "Hidden from the site." : "Published.");
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusyId(null);
    }
  }

  async function move(index: number, dir: -1 | 1) {
    const to = index + dir;
    if (!detail || to < 0 || to >= items.length) return;
    const next = [...items];
    [next[index], next[to]] = [next[to], next[index]];
    const prev = detail.items;
    setDetail({ ...detail, items: next });
    setBusyId(items[index].id);
    try {
      await api(`/api/admin/content/${collection}/order`, {
        method: "PUT",
        body: { ids: next.map((x) => x.id) },
      });
      toast("Order saved.");
    } catch (e) {
      setDetail((d) => (d ? { ...d, items: prev } : d));
      toast(errorMessage(e), "error");
    } finally {
      setBusyId(null);
    }
  }

  async function remove(item: ContentItem) {
    const ok = await confirm({
      title: `Delete “${itemTitle(item.data)}”?`,
      body: "It will be removed from the public site within seconds. This can't be undone.",
      confirmLabel: "Delete",
      danger: true,
    });
    if (!ok) return;
    setBusyId(item.id);
    try {
      await api(`/api/admin/content/${collection}/${item.id}`, { method: "DELETE" });
      toast("Item deleted.");
      setDetail((d) => (d ? { ...d, items: d.items.filter((x) => x.id !== item.id) } : d));
      refreshCollections();
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setBusyId(null);
    }
  }

  function addItem() {
    const template = items[0]?.data;
    setEditing({
      mode: "create",
      data: template ? blankFrom(template) : {},
      reference: template,
      published: true,
      startRaw: !template,
    });
  }

  function onSaved(item: ContentItem, created: boolean) {
    setEditing(null);
    if (created) {
      refreshCollections();
      reload();
    } else {
      setDetail((d) => (d ? { ...d, items: d.items.map((x) => (x.id === item.id ? item : x)) } : d));
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <span className="kicker crumbs">
            <Link href="/content">Content</Link> / {detail?.page ?? collection}
          </span>
          <h1>{detail?.label ?? collection}</h1>
          {detail?.description && <p>{detail.description}</p>}
        </div>
        <div className="page-actions">
          <button className="btn" onClick={addItem} disabled={!detail}>
            <Plus /> Add item
          </button>
        </div>
      </div>

      {error && <div className="error-box">{error}</div>}

      {detail && (
        <>
          <div className="toolbar">
            <span className="kicker">
              {items.length} item{items.length === 1 ? "" : "s"} · {items.filter((i) => i.published).length} published
            </span>
            <span className="note">Changes go live on the public site within seconds.</span>
          </div>
          <div className="items">
            {items.length === 0 && (
              <div className="empty">
                <FileText />
                <div>No items yet. Add the first one.</div>
              </div>
            )}
            {items.map((item, i) => (
              <div key={item.id} className={`item ${item.published ? "" : "draft"}`}>
                <span className="item-n">{String(i + 1).padStart(2, "0")}</span>
                <div
                  className="item-main"
                  role="button"
                  tabIndex={0}
                  onClick={() => setEditing({ mode: "edit", item })}
                  onKeyDown={(e) => e.key === "Enter" && setEditing({ mode: "edit", item })}
                >
                  <div className="item-title">{itemTitle(item.data)}</div>
                  <div className="item-sub">{itemSubtitle(item.data) || item.id}</div>
                </div>
                <label className="switch" title={item.published ? "Published" : "Hidden"}>
                  <input
                    type="checkbox"
                    aria-label={`Published: ${itemTitle(item.data)}`}
                    checked={item.published}
                    disabled={busyId === item.id}
                    onChange={() => togglePublished(item)}
                  />
                  <span className="switch-track" />
                  <span className="switch-label">{item.published ? "Live" : "Hidden"}</span>
                </label>
                <div className="item-ctrl">
                  <button
                    className="btn btn-icon"
                    aria-label="Move up"
                    title="Move up"
                    disabled={i === 0 || busyId !== null}
                    onClick={() => move(i, -1)}
                  >
                    <ArrowUp />
                  </button>
                  <button
                    className="btn btn-icon"
                    aria-label="Move down"
                    title="Move down"
                    disabled={i === items.length - 1 || busyId !== null}
                    onClick={() => move(i, 1)}
                  >
                    <ArrowDown />
                  </button>
                  <button
                    className="btn btn-ghost btn-sm"
                    onClick={() => setEditing({ mode: "edit", item })}
                  >
                    <Pencil /> Edit
                  </button>
                  <button
                    className="btn btn-icon"
                    aria-label="Delete"
                    title="Delete"
                    disabled={busyId === item.id}
                    onClick={() => remove(item)}
                  >
                    <Trash2 />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {editing && detail && (
        <ItemEditor
          collection={collection}
          collectionLabel={detail.label}
          target={editing}
          onClose={() => setEditing(null)}
          onSaved={onSaved}
        />
      )}
    </>
  );
}

/** Same keys as the template, with empty values. */
function blankFrom(template: JsonObject): JsonObject {
  const out: JsonObject = {};
  for (const [k, v] of Object.entries(template)) {
    if (typeof v === "string") out[k] = "";
    else if (typeof v === "number") out[k] = 0;
    else if (typeof v === "boolean") out[k] = false;
    else if (Array.isArray(v)) out[k] = [];
    else if (v === null) out[k] = null;
    else out[k] = blankFrom(v as JsonObject);
  }
  return out;
}
