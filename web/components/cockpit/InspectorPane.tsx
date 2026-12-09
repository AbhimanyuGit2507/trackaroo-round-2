"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  ShieldAlert,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { CATEGORY_STYLES } from "@/lib/highlight";
import type { CockpitItem, EvidenceCategory } from "@/lib/types";
import type { AdvisorState } from "./QueuePane";

interface InspectorPaneProps {
  item: CockpitItem | null;
  activeCategory: EvidenceCategory | null;
  advisorState?: AdvisorState;
  onJumpToMessage: (messageId: string) => void;
  onEscalate: () => void;
  onSendToSales: () => void;
  onApproveBooking: () => void;
}

export function InspectorPane({
  item,
  activeCategory,
  advisorState,
  onJumpToMessage,
  onEscalate,
  onSendToSales,
  onApproveBooking,
}: InspectorPaneProps) {
  const [traceTab, setTraceTab] = useState<"trace" | "json">("trace");
  const [copied, setCopied] = useState(false);

  if (!item) {
    return (
      <aside className="flex w-[410px] shrink-0 items-center justify-center border-l border-white/[0.08] bg-[#0C0C0F] text-xs text-zinc-500">
        No ticket selected.
      </aside>
    );
  }

  const { ticket, debug } = item;
  const maxStageMs = Math.max(1, ...debug.trace.map((t) => t.durationMs));

  const copyJson = () => {
    navigator.clipboard?.writeText(JSON.stringify(ticket, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <aside className="flex w-[410px] shrink-0 flex-col overflow-y-auto border-l border-white/[0.08] bg-[#0C0C0F]">
      {/* Sticky Advisor Action Bar */}
      <div className="sticky top-0 z-10 flex items-center gap-1.5 border-b border-white/[0.08] bg-[#111114]/95 px-3 py-2.5 backdrop-blur">
        <button
          type="button"
          onClick={onEscalate}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-md border px-2 py-1.5 text-[11px] font-medium transition-colors ${
            advisorState?.handedOver
              ? "border-rose-500/50 bg-rose-500/20 text-rose-200"
              : "border-white/[0.1] bg-[#16161A] text-zinc-200 hover:border-rose-500/40 hover:text-rose-200"
          }`}
        >
          <UserCheck className="h-3.5 w-3.5" />
          <span>{advisorState?.handedOver ? "Handed Over" : "Escalate"}</span>
          <kbd className="rounded bg-white/[0.08] px-1 font-mono text-[9px]">E</kbd>
        </button>

        <button
          type="button"
          onClick={onSendToSales}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-md border px-2 py-1.5 text-[11px] font-medium transition-colors ${
            advisorState?.sentToSales
              ? "border-amber-400/50 bg-amber-400/20 text-amber-200"
              : ticket.sales_lead.is_lead
              ? "border-amber-400/40 bg-amber-400/10 text-amber-300 hover:bg-amber-400/20"
              : "border-white/[0.1] bg-[#16161A] text-zinc-300 hover:border-white/[0.2]"
          }`}
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>{advisorState?.sentToSales ? "Sent" : "Sales"}</span>
          <kbd className="rounded bg-white/[0.08] px-1 font-mono text-[9px]">S</kbd>
        </button>

        <button
          type="button"
          onClick={onApproveBooking}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-md border px-2 py-1.5 text-[11px] font-medium transition-colors ${
            advisorState?.approved
              ? "border-emerald-400/50 bg-emerald-400/20 text-emerald-200"
              : "border-white/[0.1] bg-[#16161A] text-zinc-200 hover:border-emerald-400/40 hover:text-emerald-200"
          }`}
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          <span>{advisorState?.approved ? "Approved" : "Approve"}</span>
          <kbd className="rounded bg-white/[0.08] px-1 font-mono text-[9px]">A</kbd>
        </button>
      </div>

      <div className="space-y-4 p-3.5">
        {/* Alert Banners */}
        {ticket.injection_detected && (
          <div className="rounded-lg border border-violet-400/40 bg-violet-500/15 p-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-violet-200">
              <ShieldAlert className="h-4 w-4 text-violet-300" />
              <span>Prompt Injection Blocked</span>
            </div>
            <p className="mt-1 text-[11px] text-violet-200/80">
              Adversarial instruction detected &amp; ignored — ticket extracted safely.
            </p>
          </div>
        )}

        {ticket.escalation.escalate && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-500/15 p-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-rose-200">
                <AlertTriangle className="h-4 w-4 text-rose-400" />
                <span>Escalation Required</span>
              </div>
              <span className="rounded bg-rose-500/25 px-1.5 py-0.5 font-mono text-[10px] uppercase text-rose-200">
                {ticket.escalation.reason}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-rose-200/80">
              Route to Service Manager immediately.
            </p>
          </div>
        )}

        {ticket.sales_lead.is_lead && (
          <div className="rounded-lg border border-amber-400/40 bg-amber-400/10 p-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-200">
                <Sparkles className="h-4 w-4 text-amber-400" />
                <span>Hidden Sales Lead</span>
              </div>
              <span className="rounded bg-amber-400/20 px-1.5 py-0.5 font-mono text-[10px] uppercase text-amber-200">
                {ticket.sales_lead.interest}
              </span>
            </div>
            <div className="mt-2 space-y-1">
              {ticket.sales_lead.evidence.map((q, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => onJumpToMessage("m1")}
                  className="block w-full rounded border border-amber-400/20 bg-black/20 px-2 py-1 text-left text-[11px] text-amber-100 hover:border-amber-400/40"
                >
                  &ldquo;{q}&rdquo;
                </button>
              ))}
            </div>
          </div>
        )}

        {/* "Why?" Evidence Panel */}
        <div className="rounded-lg border border-white/[0.08] bg-[#111114] p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Why? · Evidence Spans
            </span>
            <span className="font-mono text-[10px] text-zinc-500">
              click to jump
            </span>
          </div>
          {debug.evidenceSpans.length === 0 ? (
            <p className="text-[11px] text-zinc-500">No evidence spans attached.</p>
          ) : (
            <div className="space-y-1.5">
              {debug.evidenceSpans.map((sp, i) => {
                const st = CATEGORY_STYLES[sp.category];
                const isActive = activeCategory === sp.category;
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => onJumpToMessage(sp.message_id)}
                    className={`block w-full rounded-md border p-2 text-left transition-colors ${
                      isActive
                        ? `${st.bg} ${st.border}`
                        : "border-white/[0.06] bg-[#16161A] hover:border-white/[0.16]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1 font-mono text-[10px] font-medium ${st.text}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} />
                        {st.label}
                      </span>
                      <span className="font-mono text-[10px] text-zinc-500">
                        {sp.message_id}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-zinc-200">
                      &ldquo;{sp.quote}&rdquo;
                    </p>
                    {sp.note && (
                      <p className="mt-0.5 text-[10px] text-zinc-400">{sp.note}</p>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Structured Ticket Grid */}
        <div className="rounded-lg border border-white/[0.08] bg-[#111114] p-3">
          <div className="mb-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            Structured Ticket
          </div>
          <div className="grid grid-cols-2 gap-1.5 font-mono text-[11px]">
            {[
              ["Intent", ticket.intent],
              ["Issue", ticket.issue_category],
              ["Urgency", ticket.urgency],
              ["Mood", ticket.mood],
              ["Customer ID", ticket.customer_id ?? "null"],
              [
                "Vehicle",
                ticket.vehicle.model
                  ? `${ticket.vehicle.model}${ticket.vehicle.reg_number ? ` (${ticket.vehicle.reg_number})` : ""}`
                  : "null",
              ],
              [
                "Requested Slot",
                ticket.requested_slot
                  ? `${ticket.requested_slot.date} · ${ticket.requested_slot.window}`
                  : "null",
              ],
              ["Booking Status", ticket.booking.status],
              ["Slot ID", ticket.booking.slot_id ?? "null"],
              ["Ticket ID", ticket.booking.ticket_id ?? "null"],
              ["Needs Human", String(ticket.needs_human)],
            ].map(([k, v]) => (
              <div
                key={k}
                className="rounded border border-white/[0.06] bg-[#16161A] px-2 py-1.5"
              >
                <div className="text-[9px] uppercase text-zinc-500">{k}</div>
                <div className="mt-0.5 truncate text-zinc-100" title={v}>
                  {v}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Execution Trace & Raw JSON Accordion */}
        <div className="rounded-lg border border-white/[0.08] bg-[#111114] p-3">
          <div className="mb-2.5 flex items-center justify-between">
            <div className="flex items-center gap-1 rounded border border-white/[0.08] bg-[#09090B] p-0.5">
              <button
                type="button"
                onClick={() => setTraceTab("trace")}
                className={`rounded px-2 py-0.5 font-mono text-[10px] ${
                  traceTab === "trace"
                    ? "bg-[#16161A] text-zinc-100"
                    : "text-zinc-500 hover:text-zinc-300"
                }`}
              >
                Execution Trace
              </button>
              <button
                type="button"
                onClick={() => setTraceTab("json")}
                className={`rounded px-2 py-0.5 font-mono text-[10px] ${
                  traceTab === "json"
                    ? "bg-[#16161A] text-zinc-100"
                    : "text-zinc-500 hover:text-zinc-300"
                }`}
              >
                Raw JSON
              </button>
            </div>
            {traceTab === "json" && (
              <button
                type="button"
                onClick={copyJson}
                className="inline-flex items-center gap-1 rounded border border-white/[0.08] bg-[#16161A] px-2 py-0.5 font-mono text-[10px] text-zinc-300 hover:text-white"
              >
                {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                <span>{copied ? "Copied" : "Copy"}</span>
              </button>
            )}
          </div>

          {traceTab === "trace" ? (
            <div className="space-y-2.5">
              <div className="grid grid-cols-2 gap-1.5 font-mono text-[10px] tabular-nums text-zinc-300">
                <div className="rounded bg-[#16161A] px-2 py-1">
                  model: <span className="text-zinc-100">{debug.modelUsed ?? "fallback"}</span>
                </div>
                <div className="rounded bg-[#16161A] px-2 py-1">
                  latency: <span className="text-sky-400">{debug.latencyMs}ms</span>
                </div>
                <div className="rounded bg-[#16161A] px-2 py-1">
                  tokens:{" "}
                  <span className="text-zinc-100">
                    {ticket.usage.prompt_tokens}+{ticket.usage.completion_tokens}
                  </span>
                </div>
                <div className="rounded bg-[#16161A] px-2 py-1">
                  tools:{" "}
                  <span className="text-emerald-400">
                    {debug.toolTelemetry.calls} calls · {debug.toolTelemetry.failuresRecovered} 503s
                  </span>
                </div>
              </div>

              <div className="space-y-1.5">
                {debug.trace.map((st, idx) => {
                  const pct = Math.max(4, Math.round((st.durationMs / maxStageMs) * 100));
                  return (
                    <div key={idx} className="space-y-0.5">
                      <div className="flex items-center justify-between font-mono text-[10px]">
                        <span className="text-zinc-300">{st.stage}</span>
                        <span className="tabular-nums text-zinc-500">{st.durationMs}ms</span>
                      </div>
                      <div className="h-1 w-full overflow-hidden rounded-full bg-white/[0.06]">
                        <div
                          className="h-full rounded-full bg-emerald-400/70"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <p className="truncate font-mono text-[10px] text-zinc-500" title={st.detail}>
                        {st.detail}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <pre className="max-h-72 overflow-auto rounded border border-white/[0.06] bg-[#09090B] p-2.5 font-mono text-[10px] leading-relaxed text-zinc-300">
              {JSON.stringify(ticket, null, 2)}
            </pre>
          )}
        </div>
      </div>
    </aside>
  );
}

