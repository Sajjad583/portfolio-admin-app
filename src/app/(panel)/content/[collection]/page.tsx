import { Suspense } from "react";
import CollectionView from "./CollectionView";

export default function CollectionPage() {
  return (
    <Suspense fallback={<span className="kicker">Loading…</span>}>
      <CollectionView />
    </Suspense>
  );
}
