import { Suspense } from "react";
import Shell from "@/components/Shell";

function Boot() {
  return (
    <div className="boot">
      <span className="brand">SA.</span>
      <span className="kicker">Loading…</span>
    </div>
  );
}

/** Every page in this group is gated by the client-side session check in <Shell>. */
export default function PanelLayout({ children }: LayoutProps<"/">) {
  return (
    <Suspense fallback={<Boot />}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}
