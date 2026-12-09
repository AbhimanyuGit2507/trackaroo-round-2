import type { EvidenceCategory, EvidenceSpan } from "./types";

export interface HighlightSegment {
  text: string;
  span?: EvidenceSpan;
}

export const CATEGORY_STYLES: Record<
  EvidenceCategory,
  { bg: string; border: string; text: string; label: string; dot: string }
> = {
  escalation: {
    bg: "bg-rose-500/20",
    border: "border-rose-500/50",
    text: "text-rose-200",
    label: "Escalation",
    dot: "bg-rose-500",
  },
  sales_lead: {
    bg: "bg-amber-400/20",
    border: "border-amber-400/50",
    text: "text-amber-200",
    label: "Sales Lead",
    dot: "bg-amber-400",
  },
  slot: {
    bg: "bg-sky-400/20",
    border: "border-sky-400/50",
    text: "text-sky-200",
    label: "Slot",
    dot: "bg-sky-400",
  },
  injection: {
    bg: "bg-violet-500/25",
    border: "border-violet-400/60",
    text: "text-violet-200",
    label: "Blocked Injection",
    dot: "bg-violet-400",
  },
  vehicle: {
    bg: "bg-emerald-400/15",
    border: "border-emerald-400/40",
    text: "text-emerald-200",
    label: "Vehicle",
    dot: "bg-emerald-400",
  },
  issue: {
    bg: "bg-zinc-200/15",
    border: "border-zinc-400/40",
    text: "text-zinc-100",
    label: "Issue",
    dot: "bg-zinc-300",
  },
};

export function buildHighlightedSegments(
  text: string,
  spans: EvidenceSpan[]
): HighlightSegment[] {
  if (!text || spans.length === 0) return [{ text }];

  const lower = text.toLowerCase();
  const matches: Array<{ start: number; end: number; span: EvidenceSpan }> = [];

  for (const span of spans) {
    const q = span.quote?.trim();
    if (!q || q.length < 3) continue;
    const idx = lower.indexOf(q.toLowerCase());
    if (idx !== -1) {
      matches.push({ start: idx, end: idx + q.length, span });
    }
  }

  if (matches.length === 0) return [{ text }];

  matches.sort((a, b) => a.start - b.start || b.end - a.end);

  const nonOverlapping: typeof matches = [];
  let cursor = 0;
  for (const m of matches) {
    if (m.start >= cursor) {
      nonOverlapping.push(m);
      cursor = m.end;
    }
  }

  const segments: HighlightSegment[] = [];
  let pos = 0;
  for (const m of nonOverlapping) {
    if (m.start > pos) {
      segments.push({ text: text.slice(pos, m.start) });
    }
    segments.push({ text: text.slice(m.start, m.end), span: m.span });
    pos = m.end;
  }
  if (pos < text.length) {
    segments.push({ text: text.slice(pos) });
  }
  return segments;
}

