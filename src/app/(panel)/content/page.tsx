"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { api, errorMessage } from "@/lib/api";
import type { CollectionSummary } from "@/lib/types";

export default function ContentPage() {
  const [collections, setCollections] = useState<CollectionSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    api<{ collections: CollectionSummary[] }>("/api/admin/content")
      .then((d) => alive && setCollections(d.collections ?? []))
      .catch((e) => alive && setError(errorMessage(e)));
    return () => {
      alive = false;
    };
  }, []);

  return (
    <>
      <div className="page-head">
        <div>
          <span className="kicker">Site content</span>
          <h1>Content</h1>
          <p>Everything the public site renders, grouped by collection.</p>
        </div>
        <span className="note">Changes go live on the public site within seconds.</span>
      </div>

      {error && <div className="error-box">{error}</div>}

      <div className="cards">
        {!collections && !error &&
          Array.from({ length: 6 }).map((_, i) => <div key={i} className="card skeleton" />)}
        {collections?.map((c) => (
          <Link key={c.key} href={`/content/${c.key}`} className="card">
            <div className="card-top">
              <span className="kicker">{c.page}</span>
              <ArrowUpRight size={15} className="muted" />
            </div>
            <h3>{c.label}</h3>
            <p>{c.description}</p>
            <div className="card-foot">
              <span className="kicker">Items</span>
              <span className="card-count">{c.count}</span>
            </div>
          </Link>
        ))}
      </div>
    </>
  );
}
