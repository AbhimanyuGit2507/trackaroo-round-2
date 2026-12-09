"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Loader2, Play, X, AlertCircle } from "lucide-react";
import { LIVE_PRESETS } from "@/lib/presets";
import type { CockpitItem } from "@/lib/types";

interface LivePlaygroundModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: (item: CockpitItem) => void;
}

export function LivePlaygroundModal({
  open,
  onClose,
  onSuccess,
}: LivePlaygroundModalProps) {
  const [selectedPreset, setSelectedPreset] = useState(LIVE_PRESETS[0].id);
  const [payloadText, setPayloadText] = useState(() =>
    JSON.stringify(LIVE_PRESETS[0].thread, null, 2)
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const agentUrl =
    process.env.NEXT_PUBLIC_AGENT_URL?.replace(/\/$/, "") || "http://localhost:8000";

  const handleSelectPreset = (id: string) => {
    const found = LIVE_PRESETS.find((p) => p.id === id);
    if (!found) return;
    setSelectedPreset(id);
    setPayloadText(JSON.stringify(found.thread, null, 2));
    setError(null);
  };

  const handleRun = async () => {
    setError(null);
    let parsedThread: unknown;
    try {
      parsedThread = JSON.parse(payloadText);
    } catch {
      setError("Invalid JSON payload. Check syntax and try again.");
      return;
    }

    setLoading(true);
    console.info(`[BayDesk:Live] POST ${agentUrl}/process/inspect`);
    try {
      const res = await fetch(`${agentUrl}/process/inspect`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsedThread),
      });
      if (!res.ok) {
        const txt = await res.text().catch(() => "");
        throw new Error(`HTTP ${res.status}: ${txt.slice(0, 180)}`);
      }
      const data = (await res.json()) as {
        ticket: CockpitItem["ticket"];
        debug: CockpitItem["debug"];
      };
      console.info(
        `[BayDesk:Live] Processed ${data.ticket.thread_id}: intent=${data.ticket.intent}, latency=${data.debug.latencyMs}ms`
      );
      onSuccess({
        thread: parsedThread as CockpitItem["thread"],
        ticket: data.ticket,
        debug: data.debug,
      });
      onClose();
    } catch (err) {
      console.warn("[BayDesk:Live] Agent request failed:", err);
      setError(
        `Could not reach live agent at ${agentUrl}/process/inspect (${
          err instanceof Error ? err.message : "network error"
        }). Point NEXT_PUBLIC_AGENT_URL to a running Docker/Render agent to run live threads; all 15 pre-processed demo threads remain interactive offline.`
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[88vh] w-full max-w-2xl flex-col rounded-xl border border-white/[0.12] bg-[#111114] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3">
              <div>
                <h2 className="text-sm font-semibold text-zinc-100">
                  Run Live Thread
                </h2>
                <p className="font-mono text-[11px] text-zinc-400">
                  POST {agentUrl}/process/inspect
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded p-1 text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 overflow-y-auto p-4">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {LIVE_PRESETS.map((p) => {
                  const active = selectedPreset === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleSelectPreset(p.id)}
                      className={`rounded-lg border p-2 text-left transition-colors ${
                        active
                          ? "border-emerald-400/50 bg-emerald-400/10"
                          : "border-white/[0.08] bg-[#16161A] hover:border-white/[0.18]"
                      }`}
                    >
                      <div className="font-mono text-[10px] text-emerald-400">
                        {p.tag}
                      </div>
                      <div className="mt-0.5 text-[11px] font-medium text-zinc-100">
                        {p.label}
                      </div>
                    </button>
                  );
                })}
              </div>

              <textarea
                value={payloadText}
                onChange={(e) => setPayloadText(e.target.value)}
                rows={13}
                spellCheck={false}
                className="w-full rounded-lg border border-white/[0.1] bg-[#09090B] p-3 font-mono text-[11px] leading-relaxed text-zinc-200 focus:border-white/[0.22] focus:outline-none"
              />

              {error && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-400/40 bg-amber-400/10 p-3 text-xs text-amber-200">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                  <p className="leading-relaxed">{error}</p>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-white/[0.08] px-4 py-3">
              <button
                type="button"
                onClick={onClose}
                className="rounded-md border border-white/[0.1] bg-[#16161A] px-3 py-1.5 text-xs text-zinc-300 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleRun}
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-md bg-zinc-50 px-3.5 py-1.5 text-xs font-medium text-zinc-950 transition-colors hover:bg-zinc-200 disabled:opacity-60"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Running Agent...</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" />
                    <span>Run Agent (POST /process/inspect)</span>
                  </>
                )}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

