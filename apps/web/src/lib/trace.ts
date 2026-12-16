import type { Span } from "@glassbox/api-client";

export type SpanNode = Span & { children: SpanNode[]; depth: number };

const MIN_BAR_PCT = 0.5;

export function spanStartMs(span: Span): number {
  return Date.parse(span.started_at);
}

export function spanEndMs(span: Span): number | null {
  return span.ended_at ? Date.parse(span.ended_at) : null;
}

/** Nest spans by `parent_id`. Siblings are ordered by start time; orphans become roots. */
export function buildSpanTree(spans: Span[]): SpanNode[] {
  const nodes = new Map<string, SpanNode>(spans.map((s) => [s.id, { ...s, children: [], depth: 0 }]));
  const roots: SpanNode[] = [];
  for (const node of nodes.values()) {
    const parent = node.parent_id ? nodes.get(node.parent_id) : undefined;
    (parent ? parent.children : roots).push(node);
  }
  const byStart = (a: SpanNode, b: SpanNode) => spanStartMs(a) - spanStartMs(b);
  const visit = (list: SpanNode[], depth: number) => {
    list.sort(byStart);
    for (const node of list) {
      node.depth = depth;
      visit(node.children, depth + 1);
    }
  };
  visit(roots, 0);
  return roots;
}

/** Depth-first list, the order rows appear in the viewer. */
export function flattenTree(nodes: SpanNode[]): SpanNode[] {
  return nodes.flatMap((node) => [node, ...flattenTree(node.children)]);
}

/** Where a span's bar sits on the run's timeline, in percent of the track. */
export function timelineBar(span: Span, runStartMs: number, runEndMs: number): { leftPct: number; widthPct: number } {
  const total = runEndMs - runStartMs;
  if (total <= 0) return { leftPct: 0, widthPct: 100 };
  const start = spanStartMs(span);
  const end = spanEndMs(span) ?? runEndMs;
  const leftPct = ((start - runStartMs) / total) * 100;
  const widthPct = Math.max(((end - start) / total) * 100, MIN_BAR_PCT);
  return { leftPct, widthPct };
}

/** Insert or replace a span by id, keeping the order spans were first seen in. */
export function upsertSpan(spans: Span[], span: Span): Span[] {
  const index = spans.findIndex((s) => s.id === span.id);
  if (index === -1) return [...spans, span];
  const next = spans.slice();
  next[index] = span;
  return next;
}
