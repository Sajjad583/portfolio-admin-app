"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Braces, Plus, Save, X } from "lucide-react";
import { api, ApiError, errorMessage } from "@/lib/api";
import { itemTitle, TITLE_KEYS } from "@/lib/format";
import type { ContentItem, JsonObject } from "@/lib/types";
import { useFeedback } from "./Feedback";
import { isMediaField, MediaThumb, mediaFolderFor, UploadButton } from "./MediaInput";

const IMAGE_ACCEPT = "image/jpeg,image/png,image/webp,image/gif,image/avif,image/svg+xml";
const acceptFor = (key: string, value: unknown) =>
  /pdf/i.test(key)
    ? "application/pdf"
    : typeof value === "string" && /\.pdf(\?.*)?$/i.test(value.trim())
      ? `${IMAGE_ACCEPT},application/pdf`
      : IMAGE_ACCEPT;

/** The services `image` field is a JSON tuple [src, alt]: returns it when it has that shape (or is empty). */
function imageTuple(text: string | undefined): string[] | null {
  try {
    const v: unknown = JSON.parse(text ?? "");
    if (Array.isArray(v) && v.every((x) => typeof x === "string")) return v as string[];
  } catch {
    /* invalid JSON: no upload row until it parses */
  }
  return null;
}

export type EditorTarget =
  | { mode: "edit"; item: ContentItem }
  | { mode: "create"; data: JsonObject; reference?: JsonObject; published: boolean; startRaw: boolean };

type Kind = "text" | "textarea" | "number" | "bool" | "list" | "nullable" | "json";

const LONG_KEYS = new Set(["desc", "lead", "text", "description", "a", "message", "note"]);
/** Arrays that are tuples / objects even when empty: always edited as JSON. */
const JSON_KEYS = new Set(["image", "links", "cta"]);
/** Optional string keys: an empty value removes the key instead of saving "". */
/** Keys that may be null: an empty input saves null. */
const NULLABLE_KEYS = new Set(["related"]);
const OPTIONAL_STRING_KEYS = new Set(["img", "cover", "workSlug", "pdf"]);

const HINTS: Record<string, Record<string, string>> = {
  projects: {
    cover: "Image URL (or /images/… path). Leave empty to use the built-in cover.",
    img: "Image URL (or /images/… path). Optional.",
    cat: "One or more of: websites, plugins, migrations.",
  },
};

function kindOf(key: string, value: unknown, ref?: unknown): Kind {
  const v = ref !== undefined && (value === undefined || isEmptyContainer(value)) ? ref : value;
  if (typeof v === "boolean") return "bool";
  if (typeof v === "number") return "number";
  if (v === null || (NULLABLE_KEYS.has(key) && typeof v === "string")) return "nullable";
  if (typeof v === "string") {
    // Image / file URLs (Cloudinary ones run past 80 chars) stay one-line inputs with an upload button.
    if (!LONG_KEYS.has(key) && isMediaField(key, v)) return "text";
    return LONG_KEYS.has(key) || v.length > 80 ? "textarea" : "text";
  }
  if (Array.isArray(v)) {
    if (JSON_KEYS.has(key)) return "json";
    return v.every((x) => typeof x === "string") ? "list" : "json";
  }
  return "json";
}

function isEmptyContainer(v: unknown) {
  return (Array.isArray(v) && v.length === 0) || (v !== null && typeof v === "object" && Object.keys(v).length === 0);
}

type FormState = {
  data: JsonObject;
  kinds: Record<string, Kind>;
  jsonText: Record<string, string>;
};

function initForm(data: JsonObject, ref?: JsonObject): FormState {
  const kinds: Record<string, Kind> = {};
  const jsonText: Record<string, string> = {};
  for (const [k, v] of Object.entries(data)) {
    kinds[k] = kindOf(k, v, ref?.[k]);
    if (kinds[k] === "json") jsonText[k] = JSON.stringify(v, null, 2);
  }
  return { data: { ...data }, kinds, jsonText };
}

function parseJson(text: string): { ok: true; value: unknown } | { ok: false; error: string } {
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch (e) {
    return { ok: false, error: (e as Error).message.replace(/^JSON\.parse: /, "") };
  }
}

export default function ItemEditor({
  collection,
  collectionLabel,
  target,
  onClose,
  onSaved,
}: {
  collection: string;
  collectionLabel: string;
  target: EditorTarget;
  onClose: () => void;
  onSaved: (item: ContentItem, created: boolean) => void;
}) {
  const { toast, confirm } = useFeedback();
  const isCreate = target.mode === "create";
  const initialData = target.mode === "edit" ? target.item.data : target.data;
  const reference = target.mode === "create" ? target.reference : undefined;

  const [form, setForm] = useState<FormState>(() => initForm(initialData, reference));
  const [published, setPublished] = useState(target.mode === "edit" ? target.item.published : target.published);
  const [raw, setRaw] = useState(target.mode === "create" && target.startRaw);
  const [rawText, setRawText] = useState(() => JSON.stringify(initialData, null, 2));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);

  const hints = HINTS[collection] ?? {};

  /* ---------- compose / validate ---------- */

  function compose(): { data?: JsonObject; errors: Record<string, string> } {
    const errs: Record<string, string> = {};
    let data: JsonObject;
    if (raw) {
      const p = parseJson(rawText);
      if (!p.ok) return { errors: { __raw: p.error } };
      if (!p.value || typeof p.value !== "object" || Array.isArray(p.value)) {
        return { errors: { __raw: "The item must be a JSON object: { … }" } };
      }
      data = { ...(p.value as JsonObject) };
    } else {
      data = { ...form.data };
      for (const [k, kind] of Object.entries(form.kinds)) {
        if (kind !== "json") continue;
        const p = parseJson(form.jsonText[k] ?? "");
        if (!p.ok) errs[k] = `Invalid JSON: ${p.error}`;
        else data[k] = p.value;
      }
      for (const [k, kind] of Object.entries(form.kinds)) {
        if (kind === "list") data[k] = (data[k] as string[]).map((s) => s.trim()).filter(Boolean);
      }
    }
    for (const k of OPTIONAL_STRING_KEYS) {
      if (typeof data[k] === "string" && !(data[k] as string).trim()) delete data[k];
    }
    for (const k of TITLE_KEYS) {
      if (k in data && typeof data[k] === "string" && !(data[k] as string).trim()) {
        errs[raw ? "__raw" : k] = `“${k}” is required.`;
      }
    }
    if (Object.keys(data).length === 0) errs[raw ? "__raw" : "__form"] = "The item is empty.";
    return { data, errors: errs };
  }

  /* ---------- field updates ---------- */

  const setValue = useCallback((key: string, value: unknown) => {
    setForm((f) => ({ ...f, data: { ...f.data, [key]: value } }));
    setErrors((e) => {
      if (!e[key]) return e;
      const next = { ...e };
      delete next[key];
      return next;
    });
    setFormError(null);
    setDirty(true);
  }, []);

  function setJson(key: string, text: string) {
    setForm((f) => ({ ...f, jsonText: { ...f.jsonText, [key]: text } }));
    const p = parseJson(text);
    setErrors((e) => {
      const next = { ...e };
      if (p.ok) delete next[key];
      else next[key] = `Invalid JSON: ${p.error}`;
      return next;
    });
    setDirty(true);
  }

  function toggleRaw() {
    if (!raw) {
      const { data, errors: errs } = compose();
      const blocking = Object.entries(errs).filter(([, v]) => v.startsWith("Invalid JSON"));
      if (!data || blocking.length) {
        setErrors(errs);
        toast("Fix the invalid JSON fields first.", "error");
        return;
      }
      setRawText(JSON.stringify(data, null, 2));
      setErrors({});
      setRaw(true);
    } else {
      const p = parseJson(rawText);
      if (!p.ok || !p.value || typeof p.value !== "object" || Array.isArray(p.value)) {
        setErrors({ __raw: p.ok ? "The item must be a JSON object: { … }" : p.error });
        toast("Fix the JSON before switching to the form.", "error");
        return;
      }
      setForm(initForm(p.value as JsonObject, reference));
      setErrors({});
      setRaw(false);
    }
  }

  /* ---------- save / close ---------- */

  async function save() {
    setFormError(null);
    const { data, errors: errs } = compose();
    setErrors(errs);
    if (!data || Object.keys(errs).length) {
      setFormError("Please fix the highlighted fields.");
      return;
    }
    setSaving(true);
    try {
      if (target.mode === "create") {
        const res = await api<{ item: ContentItem }>(`/api/admin/content/${collection}`, {
          method: "POST",
          body: { data, published },
        });
        toast(`Added to ${collectionLabel}.`);
        onSaved(res.item, true);
      } else {
        const res = await api<{ item: ContentItem }>(`/api/admin/content/${collection}/${target.item.id}`, {
          method: "PATCH",
          body: { data, published },
        });
        toast("Saved. Live on the site within seconds.");
        onSaved(res.item, false);
      }
    } catch (e) {
      let msg = errorMessage(e);
      if (e instanceof ApiError && e.details) {
        const d = Object.entries(e.details)
          .map(([k, v]) => `${k}: ${typeof v === "string" ? v : JSON.stringify(v)}`)
          .join(" · ");
        if (d) msg += ` — ${d}`;
      }
      setFormError(msg);
      toast(errorMessage(e), "error");
    } finally {
      setSaving(false);
    }
  }

  const requestClose = useCallback(async () => {
    if (saving) return;
    if (dirty) {
      const ok = await confirm({
        title: "Discard changes?",
        body: "Your unsaved edits to this item will be lost.",
        confirmLabel: "Discard",
        danger: true,
      });
      if (!ok) return;
    }
    onClose();
  }, [confirm, dirty, onClose, saving]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector(".dialog")) requestClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [requestClose]);

  const title = isCreate ? `New ${collectionLabel} item` : itemTitle(form.data);

  return (
    <>
      <div className="scrim" onClick={requestClose} />
      <aside className="drawer" role="dialog" aria-modal="true" aria-label={title}>
        <div className="drawer-head">
          <div style={{ minWidth: 0 }}>
            <span className="kicker">{isCreate ? "Add item" : "Edit item"} · {collectionLabel}</span>
            <h2>{title}</h2>
          </div>
          <button className="btn btn-icon" aria-label="Close" onClick={requestClose}>
            <X />
          </button>
        </div>

        <div className="drawer-body">
          <div className="toolbar" style={{ margin: 0 }}>
            <label className="switch">
              <input
                type="checkbox"
                checked={published}
                onChange={(e) => {
                  setPublished(e.target.checked);
                  setDirty(true);
                }}
              />
              <span className="switch-track" />
              <span className="switch-label">{published ? "Published" : "Hidden"}</span>
            </label>
            <div className="seg" role="group" aria-label="Editor mode">
              <button className={!raw ? "on" : ""} onClick={() => raw && toggleRaw()}>
                Form
              </button>
              <button className={raw ? "on" : ""} onClick={() => !raw && toggleRaw()}>
                <Braces size={11} style={{ verticalAlign: -1, marginRight: 4 }} />
                Raw JSON
              </button>
            </div>
          </div>

          {formError && <div className="error-box">{formError}</div>}

          {raw ? (
            <div className="field">
              <div className="field-label">
                <span className="kicker">Item data</span>
                <span className="field-type">json object</span>
              </div>
              <textarea
                className={`textarea code ${errors.__raw ? "invalid" : ""}`}
                style={{ minHeight: 420 }}
                spellCheck={false}
                value={rawText}
                onChange={(e) => {
                  setRawText(e.target.value);
                  setDirty(true);
                  const p = parseJson(e.target.value);
                  setErrors(p.ok ? {} : { __raw: p.error });
                }}
              />
              {errors.__raw ? (
                <span className="field-error">{errors.__raw}</span>
              ) : (
                <span className="field-hint">Valid JSON. Unknown keys are kept as-is.</span>
              )}
            </div>
          ) : (
            Object.entries(form.kinds).map(([key, kind]) => (
              <Field
                key={key}
                name={key}
                collection={collection}
                kind={kind}
                value={form.data[key]}
                jsonText={form.jsonText[key]}
                error={errors[key]}
                hint={hints[key]}
                onChange={(v) => setValue(key, v)}
                onJson={(t) => setJson(key, t)}
              />
            ))
          )}
          {!raw && Object.keys(form.kinds).length === 0 && (
            <div className="empty">No fields. Switch to Raw JSON to add some.</div>
          )}
        </div>

        <div className="drawer-foot">
          <span className="note">Changes go live on the public site within seconds.</span>
          <div className="actions">
            <button className="btn btn-ghost" onClick={requestClose} disabled={saving}>
              Cancel
            </button>
            <button className="btn" onClick={save} disabled={saving}>
              {saving ? <span className="spinner" style={{ borderTopColor: "#efeee9" }} /> : <Save />}
              {saving ? "Saving…" : isCreate ? "Create item" : "Save changes"}
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}

/* ---------- fields ---------- */

function Field({
  name,
  collection,
  kind,
  value,
  jsonText,
  error,
  hint,
  onChange,
  onJson,
}: {
  name: string;
  collection: string;
  kind: Kind;
  value: unknown;
  jsonText?: string;
  error?: string;
  hint?: string;
  onChange: (v: unknown) => void;
  onJson: (t: string) => void;
}) {
  const id = `f-${name}`;
  const [uploadError, setUploadError] = useState<string | null>(null);
  const folder = mediaFolderFor(collection, name);
  const typeLabel: Record<Kind, string> = {
    text: "text",
    textarea: "text",
    number: "number",
    bool: "yes / no",
    list: "list",
    nullable: "text · empty = none",
    json: "json",
  };

  let control: React.ReactNode;
  switch (kind) {
    case "bool":
      control = (
        <label className="check">
          <input id={id} type="checkbox" checked={Boolean(value)} onChange={(e) => onChange(e.target.checked)} />
          <span>{value ? "Yes" : "No"}</span>
        </label>
      );
      break;
    case "number":
      control = (
        <input
          id={id}
          className={`input ${error ? "invalid" : ""}`}
          type="number"
          value={typeof value === "number" && !Number.isNaN(value) ? value : ""}
          onChange={(e) => onChange(e.target.value === "" ? 0 : Number(e.target.value))}
        />
      );
      break;
    case "textarea":
      control = (
        <textarea
          id={id}
          className={`textarea ${error ? "invalid" : ""}`}
          value={typeof value === "string" ? value : ""}
          onChange={(e) => onChange(e.target.value)}
        />
      );
      break;
    case "list":
      control = <ListField value={Array.isArray(value) ? (value as string[]) : []} onChange={onChange} />;
      break;
    case "json": {
      const tuple = name === "image" ? imageTuple(jsonText) : null;
      control = (
        <>
          <textarea
            id={id}
            className={`textarea code ${error ? "invalid" : ""}`}
            spellCheck={false}
            value={jsonText ?? ""}
            onChange={(e) => onJson(e.target.value)}
          />
          {tuple && (
            <div className="media-row">
              <MediaThumb src={tuple[0] ?? ""} />
              <span className="field-hint media-row-note">
                {tuple[0] ? "Upload a new image to replace the first entry (src)." : "Upload an image to set the first entry (src)."}
              </span>
              <UploadButton
                folder={folder}
                accept={IMAGE_ACCEPT}
                onError={setUploadError}
                onUploaded={(item) => {
                  const next = tuple.length ? [...tuple] : [""];
                  next[0] = item.url;
                  onJson(JSON.stringify(next, null, 2));
                }}
              />
            </div>
          )}
        </>
      );
      break;
    }
    default: {
      // "text" and "nullable" (an empty nullable input saves null)
      const nullable = kind === "nullable";
      const text = typeof value === "string" ? value : nullable ? "" : String(value ?? "");
      const input = (
        <input
          id={id}
          className={`input ${error ? "invalid" : ""}`}
          value={text}
          placeholder={nullable ? "(none)" : undefined}
          onChange={(e) => {
            setUploadError(null);
            onChange(nullable && e.target.value === "" ? null : e.target.value);
          }}
        />
      );
      control =
        isMediaField(name, value) ? (
          <div className="media-row">
            <MediaThumb src={text} />
            {input}
            <UploadButton
              folder={folder}
              accept={acceptFor(name, value)}
              onError={setUploadError}
              onUploaded={(item) => onChange(item.url)}
            />
          </div>
        ) : (
          input
        );
    }
  }

  const shownError = error ?? uploadError;
  return (
    <div className="field">
      <div className="field-label">
        <label htmlFor={id} className="kicker">
          {name}
        </label>
        <span className="field-type">{typeLabel[kind]}</span>
      </div>
      {control}
      {shownError ? (
        <span className="field-error">{shownError}</span>
      ) : hint ? (
        <span className="field-hint">{hint}</span>
      ) : null}
    </div>
  );
}

function ListField({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const update = (i: number, s: string) => onChange(value.map((x, j) => (j === i ? s : x)));
  const remove = (i: number) => onChange(value.filter((_, j) => j !== i));
  const move = (i: number, d: -1 | 1) => {
    const to = i + d;
    if (to < 0 || to >= value.length) return;
    const next = [...value];
    [next[i], next[to]] = [next[to], next[i]];
    onChange(next);
  };
  return (
    <div className="list-rows">
      {value.map((s, i) => (
        <div className="list-row" key={i}>
          <span className="n">{i + 1}</span>
          <input className="input" value={s} onChange={(e) => update(i, e.target.value)} />
          <div className="item-ctrl">
            <button type="button" className="btn btn-icon" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}>
              <ArrowUp />
            </button>
            <button
              type="button"
              className="btn btn-icon"
              aria-label="Move down"
              disabled={i === value.length - 1}
              onClick={() => move(i, 1)}
            >
              <ArrowDown />
            </button>
            <button type="button" className="btn btn-icon" aria-label="Remove" onClick={() => remove(i)}>
              <X />
            </button>
          </div>
        </div>
      ))}
      <button type="button" className="btn btn-ghost btn-sm" style={{ alignSelf: "flex-start" }} onClick={() => onChange([...value, ""])}>
        <Plus /> Add
      </button>
    </div>
  );
}
