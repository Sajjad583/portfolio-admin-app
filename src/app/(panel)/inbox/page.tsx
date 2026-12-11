import { Suspense } from "react";
import InboxView from "./InboxView";

export default function InboxPage() {
  return (
    <Suspense fallback={<span className="kicker">Loading inbox…</span>}>
      <InboxView />
    </Suspense>
  );
}
