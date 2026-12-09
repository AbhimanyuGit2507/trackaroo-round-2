"use client";

import { useEffect, useState } from "react";
import type { EvalResults } from "@/lib/types";

export function BenchmarksSection() {
  const [results, setResults] = useState<EvalResults | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/results.json")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: EvalResults | null) => {
        if (active) {
          setResults(data);
          setLoaded(true);
        }
      })
      .catch(() => {
        if (active) setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const pct = (v: number | null | undefined) =>
    typeof v === "number" ? `${(v * 100).toFixed(1)}%` : "—";

  const metrics = [
    {
      label: "Intent F1",
      value: results ? pct(results.intent_f1) : "—",
      accent: "text-zinc-50",
    },
    {
      label: "Field Accuracy",
      value: results ? pct(results.field_accuracy) : "—",
      accent: "text-zinc-50",
    },
    {
      label: "Escalation Recall",
      value: results ? pct(results.escalation_recall) : "—",
      accent: "text-rose-400",
    },
    {
      label: "Duplicate Tickets",
      value:
        results && results.duplicate_tickets !== undefined && results.duplicate_tickets !== null
          ? String(results.duplicate_tickets)
          : "—",
      accent: "text-emerald-400",
    },
    {
      label: "Avg LLM Calls / Thread",
      value:
        results && typeof results.avg_llm_calls === "number"
          ? results.avg_llm_calls.toFixed(2)
          : "—",
      accent: "text-sky-400",
    },
  ];

  return (
    <section id="benchmarks" className="border-b border-white/[0.08] bg-[#09090B]">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="grid grid-cols-2 divide-y divide-white/[0.08] rounded-xl border border-white/[0.08] bg-[#111114] sm:grid-cols-5 sm:divide-x sm:divide-y-0">
          {metrics.map((m) => (
            <div key={m.label} className="px-5 py-5">
              <div className="text-xs font-medium text-zinc-400">{m.label}</div>
              {!loaded ? (
                <div className="mt-2 h-7 w-20 animate-pulse rounded bg-white/[0.06]" />
              ) : (
                <div className={`mt-1.5 font-mono text-2xl font-semibold tabular-nums ${m.accent}`}>
                  {m.value}
                </div>
              )}
            </div>
          ))}
        </div>
        <p className="mt-3 text-center font-mono text-[11px] text-zinc-500">
          Measured honestly on the {results?.n_threads ?? 60}-thread Sharma Motors dev benchmark under live 15% HTTP 503 tool-failure injection (<code className="text-zinc-400">results.json</code>). Zero hand-picked demos.
        </p>
      </div>
    </section>
  );
}

