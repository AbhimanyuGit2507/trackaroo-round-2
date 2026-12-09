"use client";

import Link from "next/link";
import { HelpCircle, Zap } from "lucide-react";
import type { CockpitItem } from "@/lib/types";

interface TopTelemetryBarProps {
  items: CockpitItem[];
  onOpenLive: () => void;
  onOpenShortcuts: () => void;
}

export function TopTelemetryBar({
  items,
  onOpenLive,
  onOpenShortcuts,
}: TopTelemetryBarProps) {
  const count = items.length;
  const avgCalls =
    count > 0
      ? (items.reduce((s, i) => s + i.ticket.usage.llm_calls, 0) / count).toFixed(2)
      : "—";
  const avgTokens =
    count > 0
      ? Math.round(
          items.reduce(
            (s, i) =>
              s + i.ticket.usage.prompt_tokens + i.ticket.usage.completion_tokens,
            0
          ) / count
        ).toLocaleString()
      : "—";

  const sortedLatencies = items
    .map((i) => i.debug.latencyMs)
    .sort((a, b) => a - b);
  const p50Latency =
    sortedLatencies.length > 0
      ? `${sortedLatencies[Math.floor((sortedLatencies.length - 1) * 0.5)]}ms`
      : "—";

  const recovered503 = items.reduce(
    (s, i) => s + (i.debug.toolTelemetry?.failuresRecovered ?? 0),
    0
  );

  return (
    <header className="flex h-12 shrink-0 items-center justify-between border-b border-white/[0.08] bg-[#09090B] px-3 sm:px-4">
      {/* Left: Brand & Dealership */}
      <div className="flex items-center gap-2.5 min-w-0">
        <Link
          href="/"
          className="flex items-center gap-2 text-zinc-100 transition-opacity hover:opacity-80"
          title="Back to BayDesk Landing"
        >
          <span className="flex h-6 w-6 items-center justify-center rounded border border-white/[0.14] bg-[#111114] text-emerald-400">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              className="h-3.5 w-3.5"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M4 17V7l8-4 8 4v10l-8 4-8-4Z" />
              <path d="M9 12h6" />
              <path d="M12 9v6" />
            </svg>
          </span>
          <span className="text-xs font-semibold tracking-tight">BayDesk</span>
        </Link>
        <span className="text-zinc-700">/</span>
        <span className="hidden truncate text-xs text-zinc-400 sm:inline">
          Sharma Motors · Service Bay Cockpit
        </span>
        <span className="rounded border border-white/[0.08] bg-[#111114] px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-zinc-300">
          {count} threads
        </span>
      </div>

      {/* Center: Live Telemetry Strip */}
      <div className="hidden items-center gap-4 font-mono text-[11px] tabular-nums lg:flex">
        <div className="flex items-center gap-1.5">
          <span className="text-zinc-500">AVG CALLS</span>
          <span className="text-zinc-100">{avgCalls}</span>
        </div>
        <div className="h-3 w-px bg-white/[0.08]" />
        <div className="flex items-center gap-1.5">
          <span className="text-zinc-500">AVG TOKENS</span>
          <span className="text-zinc-100">{avgTokens}</span>
        </div>
        <div className="h-3 w-px bg-white/[0.08]" />
        <div className="flex items-center gap-1.5">
          <span className="text-zinc-500">P50 LATENCY</span>
          <span className="text-sky-400">{p50Latency}</span>
        </div>
        <div className="h-3 w-px bg-white/[0.08]" />
        <div className="flex items-center gap-1.5 rounded border border-emerald-400/25 bg-emerald-400/10 px-2 py-0.5 text-emerald-300">
          <span>503 RECOVERED</span>
          <span className="font-semibold">{recovered503}</span>
        </div>
      </div>

      {/* Right: Actions */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onOpenLive}
          className="inline-flex items-center gap-1.5 rounded-md bg-zinc-50 px-2.5 py-1 text-xs font-medium text-zinc-950 transition-colors hover:bg-zinc-200"
        >
          <Zap className="h-3.5 w-3.5" />
          <span>Live Thread</span>
          <kbd className="ml-0.5 rounded bg-zinc-950/15 px-1 font-mono text-[10px]">
            L
          </kbd>
        </button>
        <button
          type="button"
          onClick={onOpenShortcuts}
          title="Keyboard Shortcuts (?)"
          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-white/[0.1] bg-[#111114] text-zinc-400 transition-colors hover:border-white/[0.2] hover:text-zinc-100"
        >
          <HelpCircle className="h-3.5 w-3.5" />
        </button>
      </div>
    </header>
  );
}

