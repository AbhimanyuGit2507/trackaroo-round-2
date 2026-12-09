"use client";

import type { RefObject } from "react";
import { motion } from "framer-motion";
import { Search, ShieldAlert } from "lucide-react";
import type { CockpitItem } from "@/lib/types";

export type QueueFilter =
  | "all"
  | "escalated"
  | "leads"
  | "awaiting"
  | "booked"
  | "injections";

export interface AdvisorState {
  handedOver?: string;
  sentToSales?: string;
  approved?: string;
}

interface QueuePaneProps {
  allItems: CockpitItem[];
  filteredItems: CockpitItem[];
  activeId: string | null;
  filter: QueueFilter;
  search: string;
  searchInputRef: RefObject<HTMLInputElement | null>;
  advisorStates: Record<string, AdvisorState>;
  onSelect: (threadId: string) => void;
  onFilterChange: (f: QueueFilter) => void;
  onSearchChange: (q: string) => void;
}

export function QueuePane({
  allItems,
  filteredItems,
  activeId,
  filter,
  search,
  searchInputRef,
  advisorStates,
  onSelect,
  onFilterChange,
  onSearchChange,
}: QueuePaneProps) {
  const counts = {
    all: allItems.length,
    escalated: allItems.filter((i) => i.ticket.escalation.escalate).length,
    leads: allItems.filter((i) => i.ticket.sales_lead.is_lead).length,
    awaiting: allItems.filter((i) => i.ticket.booking.status === "awaiting_customer").length,
    booked: allItems.filter((i) => i.ticket.booking.status === "booked").length,
    injections: allItems.filter((i) => i.ticket.injection_detected).length,
  };

  const tabs: Array<{ id: QueueFilter; label: string; count: number; tone?: string }> = [
    { id: "all", label: "All", count: counts.all },
    { id: "escalated", label: "Escalated", count: counts.escalated, tone: "text-rose-400" },
    { id: "leads", label: "Leads", count: counts.leads, tone: "text-amber-400" },
    { id: "awaiting", label: "Awaiting", count: counts.awaiting },
    { id: "booked", label: "Booked", count: counts.booked, tone: "text-emerald-400" },
    { id: "injections", label: "Injections", count: counts.injections, tone: "text-violet-400" },
  ];

  const getPriorityBar = (item: CockpitItem) => {
    if (item.ticket.escalation.escalate) return "bg-rose-500";
    if (item.ticket.sales_lead.is_lead) return "bg-amber-400";
    if (item.ticket.booking.status === "booked") return "bg-emerald-400";
    if (item.ticket.booking.status === "awaiting_customer") return "bg-amber-400/70";
    return "bg-zinc-600";
  };

  return (
    <aside className="flex w-[320px] shrink-0 flex-col border-r border-white/[0.08] bg-[#0C0C0F]">
      {/* Search */}
      <div className="border-b border-white/[0.08] p-2.5">
        <div className="relative flex items-center">
          <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-zinc-500" />
          <input
            ref={searchInputRef}
            type="text"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search reg plate, customer, intent..."
            className="w-full rounded-md border border-white/[0.08] bg-[#111114] py-1.5 pl-8 pr-7 font-mono text-[11px] text-zinc-100 placeholder:text-zinc-500 focus:border-white/[0.2] focus:outline-none"
          />
          <kbd className="pointer-events-none absolute right-2 rounded border border-white/[0.1] bg-[#16161A] px-1 font-mono text-[10px] text-zinc-500">
            /
          </kbd>
        </div>

        {/* Filter Pills */}
        <div className="mt-2 flex items-center gap-1 overflow-x-auto pb-0.5">
          {tabs.map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onFilterChange(tab.id)}
                className={`relative shrink-0 rounded px-2 py-1 text-[11px] font-medium transition-colors ${
                  active ? "text-zinc-50" : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="cockpit-filter-pill"
                    transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute inset-0 rounded border border-white/[0.12] bg-[#16161A]"
                  />
                )}
                <span className="relative z-10 flex items-center gap-1">
                  <span>{tab.label}</span>
                  <span className={`font-mono text-[10px] tabular-nums ${tab.tone ?? "text-zinc-500"}`}>
                    {tab.count}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Queue List */}
      <div className="flex-1 overflow-y-auto divide-y divide-white/[0.06]">
        {filteredItems.length === 0 ? (
          <div className="p-6 text-center text-xs text-zinc-500">
            No threads match this filter.
          </div>
        ) : (
          filteredItems.map((item) => {
            const t = item.ticket;
            const isSelected = t.thread_id === activeId;
            const adv = advisorStates[t.thread_id];

            return (
              <button
                key={t.thread_id}
                type="button"
                onClick={() => onSelect(t.thread_id)}
                className={`group relative flex w-full text-left transition-colors ${
                  isSelected
                    ? "bg-[#16161A]"
                    : "bg-transparent hover:bg-[#111114]"
                }`}
              >
                <span
                  className={`w-1 shrink-0 ${getPriorityBar(item)} ${
                    isSelected ? "opacity-100" : "opacity-60 group-hover:opacity-100"
                  }`}
                />
                <div className="min-w-0 flex-1 px-3 py-2.5">
                  {/* Top Line */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span className="font-mono text-[11px] font-semibold text-zinc-300">
                        {t.thread_id}
                      </span>
                      <span className="truncate text-xs font-medium text-zinc-100">
                        {t.vehicle.model ?? "Unknown Vehicle"}
                      </span>
                    </div>
                    {t.vehicle.reg_number && (
                      <span className="shrink-0 rounded border border-white/[0.08] bg-[#111114] px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-zinc-300">
                        {t.vehicle.reg_number}
                      </span>
                    )}
                  </div>

                  {/* Middle Line */}
                  <p className="mt-1 truncate text-[11px] text-zinc-400">
                    {item.debug.summary}
                  </p>

                  {/* Bottom Badges */}
                  <div className="mt-1.5 flex flex-wrap items-center gap-1">
                    <span className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] text-zinc-300">
                      {t.intent}
                    </span>
                    {t.escalation.escalate && (
                      <span className="rounded border border-rose-500/30 bg-rose-500/15 px-1.5 py-0.5 font-mono text-[10px] text-rose-300">
                        {t.escalation.reason}
                      </span>
                    )}
                    {t.sales_lead.is_lead && (
                      <span className="rounded border border-amber-400/30 bg-amber-400/15 px-1.5 py-0.5 font-mono text-[10px] text-amber-300">
                        {t.sales_lead.interest}
                      </span>
                    )}
                    {t.injection_detected && (
                      <span className="inline-flex items-center gap-0.5 rounded border border-violet-400/30 bg-violet-500/15 px-1.5 py-0.5 font-mono text-[10px] text-violet-300">
                        <ShieldAlert className="h-2.5 w-2.5" />
                        inj
                      </span>
                    )}
                    {adv?.handedOver && (
                      <span className="rounded bg-rose-500/20 px-1.5 py-0.5 font-mono text-[10px] text-rose-200">
                        Handed Over
                      </span>
                    )}
                    {adv?.sentToSales && (
                      <span className="rounded bg-amber-400/20 px-1.5 py-0.5 font-mono text-[10px] text-amber-200">
                        Sent to Sales
                      </span>
                    )}
                    {adv?.approved && (
                      <span className="rounded bg-emerald-400/20 px-1.5 py-0.5 font-mono text-[10px] text-emerald-200">
                        Approved
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
}

