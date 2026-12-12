"use client";

import { useRef, useState } from "react";
import { FileText, Upload } from "lucide-react";
import { errorMessage, MEDIA_ACCEPT, uploadMedia, type MediaItem } from "@/lib/api";
import { useFeedback } from "./Feedback";

const MEDIA_KEY = /(cover|shot|logo|image|portrait|photo|picture|avatar|thumb|icon_?url|pdf|^img$)/i;
const MEDIA_VALUE = /(\.(jpe?g|png|webp|gif|avif|svg|pdf)(\?.*)?$|res\.cloudinary\.com)/i;

export const isHttpUrl = (v: string) => /^https?:\/\/\S+$/i.test(v.trim());
export const isPdf = (v: string) => /\.pdf(\?.*)?$/i.test(v.trim());

/** A string field that holds an image or file: by its key name, or by a value that looks like one. */
export function isMediaField(key: string, value: unknown): boolean {
  if (value !== undefined && value !== null && typeof value !== "string") return false;
  if (MEDIA_KEY.test(key) && !/alt$/i.test(key)) return true;
  const v = typeof value === "string" ? value.trim() : "";
  return v !== "" && !/\s/.test(v) && MEDIA_VALUE.test(v);
}

/** Cloudinary sub-folder for an editor upload, from the collection and the field name. */
export function mediaFolderFor(collection: string, key: string): string {
  if (/logo/i.test(key) || /logo/i.test(collection)) return "logos";
  if (/portrait|avatar/i.test(key)) return "portrait";
  if (/certif/i.test(collection)) return "certificates";
  if (/service/i.test(collection)) return "services";
  if (/project|work/i.test(collection)) return "projects";
  return "uploads";
}

/** Small preview: an image for full http(s) image URLs, a file icon for PDFs, an empty box otherwise. */
export function MediaThumb({ src, className = "thumb" }: { src: string; className?: string }) {
  const [broken, setBroken] = useState<string | null>(null);
  const url = src.trim();
  if (url && isPdf(url)) {
    return (
      <a className={`${className} thumb-file`} href={isHttpUrl(url) ? url : undefined} target="_blank" rel="noreferrer" title="Open PDF">
        <FileText />
      </a>
    );
  }
  if (!url || !isHttpUrl(url) || broken === url) return <span className={`${className} thumb-empty`} aria-hidden="true" />;
  return (
    <a className={className} href={url} target="_blank" rel="noreferrer" title="Open full size">
      {/* eslint-disable-next-line @next/next/no-img-element -- remote media preview, any host */}
      <img src={url} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(url)} />
    </a>
  );
}

/** "Upload" button: picks one file, uploads it with progress and hands back the stored item. */
export function UploadButton({
  folder,
  accept = MEDIA_ACCEPT,
  label = "Upload",
  onUploaded,
  onError,
}: {
  folder: string;
  accept?: string;
  label?: string;
  onUploaded: (item: MediaItem) => void;
  onError?: (message: string | null) => void;
}) {
  const { toast } = useFeedback();
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);

  async function start(file: File) {
    onError?.(null);
    setProgress(0);
    try {
      const item = await uploadMedia(file, folder, { onProgress: setProgress });
      onUploaded(item);
      toast("Uploaded. Save the item to keep it.");
    } catch (e) {
      const msg = errorMessage(e);
      onError?.(msg);
      toast(msg, "error");
    } finally {
      setProgress(null);
    }
  }

  const busy = progress !== null;
  return (
    <>
      <input
        ref={input}
        type="file"
        accept={accept}
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) start(file);
        }}
      />
      <button
        type="button"
        className="btn btn-ghost btn-sm upload-btn"
        disabled={busy}
        aria-busy={busy}
        onClick={() => input.current?.click()}
      >
        {busy ? <span className="spinner" /> : <Upload />}
        {busy ? `${progress}%` : label}
      </button>
    </>
  );
}
