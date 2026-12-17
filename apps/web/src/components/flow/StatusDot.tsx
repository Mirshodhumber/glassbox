import type { Span } from "@glassbox/api-client";

const COLOUR: Record<Span["status"], string> = {
  running: "bg-sky-400 motion-safe:animate-pulse",
  ok: "bg-emerald-400",
  error: "bg-rose-500",
};

/** A step's status as a coloured dot, with the status in words for screen readers. */
export function StatusDot({ status, className = "size-1.5" }: { status: Span["status"]; className?: string }) {
  return (
    <span className={`inline-block shrink-0 rounded-full ${COLOUR[status]} ${className}`}>
      <span className="sr-only">{status}</span>
    </span>
  );
}
