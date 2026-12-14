/**
 * A small wireframe globe that slowly turns: two meridians sweep across
 * (scaleX in/out, half a turn apart) over fixed parallels. currentColor,
 * line only. Static under prefers-reduced-motion (see globals.css).
 */
export default function WireGlobe({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={0.9}
      aria-hidden
      className={`vii-globe ${className}`}
    >
      <circle cx="12" cy="12" r="10" />
      <path d="M2 12h20M3.6 7h16.8M3.6 17h16.8" />
      <ellipse className="vii-globe__m vii-globe__m--a" cx="12" cy="12" rx="10" ry="10" />
      <ellipse className="vii-globe__m vii-globe__m--b" cx="12" cy="12" rx="10" ry="10" />
      <path d="M12 2v20" />
    </svg>
  );
}
