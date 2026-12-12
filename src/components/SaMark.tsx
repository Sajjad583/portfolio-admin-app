/** The portfolio's "SA." line mark (same SVG as the public site's header logo). Monochrome: uses currentColor. */
export default function SaMark({ className = "mark" }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 34 28"
      width="34"
      height="28"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinejoin="miter"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M14 5.5H5.5V14h7v8.5H4" />
      <path d="M17.5 24 22.5 5l5 19" />
      <path d="M19.6 16.5h5.8" />
      <circle cx="31.6" cy="22.2" r="1.8" fill="currentColor" stroke="none" />
    </svg>
  );
}
