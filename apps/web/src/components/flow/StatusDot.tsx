import type { Span } from "@glassbox/api-client";

const COLOUR: Record<Span["status"], string> = {
  running: "bg-now motion-safe:animate-pulse",
  ok: "bg-edge",
  error: "bg-look-fill",
};

/** A step's status as a coloured dot, with the status in words for screen readers. */
export function StatusDot({ status, className = "size-1.5" }: { status: Span["status"]; className?: string }) {
  return (
    <span className={`inline-block shrink-0 rounded-full ${COLOUR[status]} ${className}`}>
      <span className="sr-only">{status}</span>
    </span>
  );
}
