"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { TopTelemetryBar } from "@/components/cockpit/TopTelemetryBar";
import {
  QueuePane,
  type AdvisorState,
  type QueueFilter,
} from "@/components/cockpit/QueuePane";
import {
  ConversationPane,
  type LocalAdvisorNote,
} from "@/components/cockpit/ConversationPane";
import { InspectorPane } from "@/components/cockpit/InspectorPane";
import { LivePlaygroundModal } from "@/components/cockpit/LivePlaygroundModal";
import { ShortcutsModal } from "@/components/cockpit/ShortcutsModal";
import type { CockpitItem, EvidenceCategory } from "@/lib/types";

function priorityScore(item: CockpitItem): number {
  const t = item.ticket;
  if (t.escalation.escalate) return 0;
  if (t.needs_human) return 1;
  if (t.sales_lead.is_lead) return 2;
  if (t.booking.status === "awaiting_customer") return 3;
  if (t.booking.status === "booked") return 4;
  return 5;
}

export default function CockpitPage() {
  const [items, setItems] = useState<CockpitItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [filter, setFilter] = useState<QueueFilter>("all");
  const [search, setSearch] = useState("");
  const [focusedMessageId, setFocusedMessageId] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState<EvidenceCategory | null>(
    null
  );
  const [advisorStates, setAdvisorStates] = useState<Record<string, AdvisorState>>(
    {}
  );
  const [notesByThread, setNotesByThread] = useState<
    Record<string, LocalAdvisorNote[]>
  >({});
  const [liveOpen, setLiveOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2600);
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/demo-tickets.json")
      .then((r) => (r.ok ? r.json() : []))
      .then((data: CockpitItem[]) => {
        if (!active) return;
        const sorted = [...data].sort(
          (a, b) => priorityScore(a) - priorityScore(b)
        );
        console.info(`[BayDesk:Cockpit] Loaded ${sorted.length} demo threads.`);
        setItems(sorted);
        if (sorted.length > 0) {
          setActiveId(sorted[0].ticket.thread_id);
        }
        setLoading(false);
      })
      .catch((err) => {
        console.error("[BayDesk:Cockpit] Failed to load /demo-tickets.json:", err);
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      const t = item.ticket;
      if (filter === "escalated" && !t.escalation.escalate) return false;
      if (filter === "leads" && !t.sales_lead.is_lead) return false;
      if (filter === "awaiting" && t.booking.status !== "awaiting_customer")
        return false;
      if (filter === "booked" && t.booking.status !== "booked") return false;
      if (filter === "injections" && !t.injection_detected) return false;

      if (!q) return true;
      const hay = [
        t.thread_id,
        t.customer_id ?? "",
        t.intent,
        t.vehicle.model ?? "",
        t.vehicle.reg_number ?? "",
        item.debug.summary,
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [items, filter, search]);

  const activeItem = useMemo(
    () => items.find((i) => i.ticket.thread_id === activeId) ?? null,
    [items, activeId]
  );

  const handleSelectThread = useCallback((tid: string) => {
    setActiveId(tid);
    setFocusedMessageId(null);
    setActiveCategory(null);
  }, []);

  const handleEscalate = useCallback(() => {
    if (!activeItem) return;
    const tid = activeItem.ticket.thread_id;
    const ts = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    setAdvisorStates((prev) => ({
      ...prev,
      [tid]: { ...prev[tid], handedOver: prev[tid]?.handedOver ? undefined : ts },
    }));
    showToast(`Thread ${tid}: Handed over to Service Manager`);
  }, [activeItem, showToast]);

  const handleSendToSales = useCallback(() => {
    if (!activeItem) return;
    const tid = activeItem.ticket.thread_id;
    const ts = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    setAdvisorStates((prev) => ({
      ...prev,
      [tid]: { ...prev[tid], sentToSales: prev[tid]?.sentToSales ? undefined : ts },
    }));
    showToast(`Thread ${tid}: Sales lead logged for showroom floor`);
  }, [activeItem, showToast]);

  const handleApproveBooking = useCallback(() => {
    if (!activeItem) return;
    const tid = activeItem.ticket.thread_id;
    const ts = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    setAdvisorStates((prev) => ({
      ...prev,
      [tid]: { ...prev[tid], approved: prev[tid]?.approved ? undefined : ts },
    }));
    showToast(`Thread ${tid}: Booking approved`);
  }, [activeItem, showToast]);

  const handleAddNote = useCallback(
    (text: string) => {
      if (!activeItem) return;
      const tid = activeItem.ticket.thread_id;
      const ts = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      setNotesByThread((prev) => ({
        ...prev,
        [tid]: [
          ...(prev[tid] ?? []),
          { id: `${Date.now()}`, ts, text },
        ],
      }));
      showToast(`Advisor note logged on ${tid}`);
    },
    [activeItem, showToast]
  );

  // Global keyboard-first controls
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      const inInput = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";

      if (e.key === "Escape") {
        setLiveOpen(false);
        setShortcutsOpen(false);
        if (inInput) target?.blur();
        return;
      }

      if (inInput) return;

      if (e.key === "/") {
        e.preventDefault();
        searchInputRef.current?.focus();
        return;
      }
      if (e.key === "?") {
        e.preventDefault();
        setShortcutsOpen((o) => !o);
        return;
      }
      if (e.key === "l" || e.key === "L") {
        e.preventDefault();
        setLiveOpen(true);
        return;
      }
      if (e.key === "e" || e.key === "E") {
        e.preventDefault();
        handleEscalate();
        return;
      }
      if (e.key === "s" || e.key === "S") {
        e.preventDefault();
        handleSendToSales();
        return;
      }
      if (e.key === "a" || e.key === "A") {
        e.preventDefault();
        handleApproveBooking();
        return;
      }

      if (
        e.key === "j" ||
        e.key === "J" ||
        e.key === "ArrowDown" ||
        e.key === "k" ||
        e.key === "K" ||
        e.key === "ArrowUp"
      ) {
        if (filteredItems.length === 0) return;
        e.preventDefault();
        const curIdx = filteredItems.findIndex(
          (i) => i.ticket.thread_id === activeId
        );
        const delta = e.key === "j" || e.key === "J" || e.key === "ArrowDown" ? 1 : -1;
        const nextIdx =
          curIdx === -1
            ? 0
            : (curIdx + delta + filteredItems.length) % filteredItems.length;
        handleSelectThread(filteredItems[nextIdx].ticket.thread_id);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    filteredItems,
    activeId,
    handleSelectThread,
    handleEscalate,
    handleSendToSales,
    handleApproveBooking,
  ]);

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[#09090B] text-zinc-100">
      <TopTelemetryBar
        items={items}
        onOpenLive={() => setLiveOpen(true)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
      />

      {loading ? (
        <div className="flex flex-1 items-center justify-center font-mono text-xs text-zinc-500">
          Loading Service Bay Cockpit...
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 overflow-hidden">
          <QueuePane
            allItems={items}
            filteredItems={filteredItems}
            activeId={activeId}
            filter={filter}
            search={search}
            searchInputRef={searchInputRef}
            advisorStates={advisorStates}
            onSelect={handleSelectThread}
            onFilterChange={setFilter}
            onSearchChange={setSearch}
          />

          <ConversationPane
            item={activeItem}
            focusedMessageId={focusedMessageId}
            activeCategory={activeCategory}
            localNotes={activeItem ? notesByThread[activeItem.ticket.thread_id] ?? [] : []}
            onCategorySelect={(cat) => setActiveCategory(cat)}
            onAddNote={handleAddNote}
          />

          <InspectorPane
            item={activeItem}
            activeCategory={activeCategory}
            advisorState={
              activeItem ? advisorStates[activeItem.ticket.thread_id] : undefined
            }
            onJumpToMessage={(msgId) => {
              setFocusedMessageId(null);
              requestAnimationFrame(() => setFocusedMessageId(msgId));
            }}
            onEscalate={handleEscalate}
            onSendToSales={handleSendToSales}
            onApproveBooking={handleApproveBooking}
          />
        </div>
      )}

      <LivePlaygroundModal
        open={liveOpen}
        onClose={() => setLiveOpen(false)}
        onSuccess={(newItem) => {
          setItems((prev) => [
            newItem,
            ...prev.filter((i) => i.ticket.thread_id !== newItem.ticket.thread_id),
          ]);
          handleSelectThread(newItem.ticket.thread_id);
          showToast(`Processed live thread ${newItem.ticket.thread_id}`);
        }}
      />

      <ShortcutsModal
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
      />

      {/* Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            transition={{ duration: 0.2 }}
            className="fixed bottom-4 right-4 z-50 rounded-lg border border-white/[0.14] bg-[#16161A] px-3.5 py-2 font-mono text-xs text-zinc-100 shadow-xl"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

