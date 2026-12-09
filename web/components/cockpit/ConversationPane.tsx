"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Forward, Mic, MicOff, Send } from "lucide-react";
import { buildHighlightedSegments, CATEGORY_STYLES } from "@/lib/highlight";
import type { CockpitItem, EvidenceCategory, EvidenceSpan } from "@/lib/types";

export interface LocalAdvisorNote {
  id: string;
  ts: string;
  text: string;
}

interface ConversationPaneProps {
  item: CockpitItem | null;
  focusedMessageId: string | null;
  activeCategory: EvidenceCategory | null;
  localNotes: LocalAdvisorNote[];
  onCategorySelect: (cat: EvidenceCategory | null) => void;
  onAddNote: (text: string) => void;
}

export function ConversationPane({
  item,
  focusedMessageId,
  activeCategory,
  localNotes,
  onCategorySelect,
  onAddNote,
}: ConversationPaneProps) {
  const [noteInput, setNoteInput] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState<string | null>(null);
  const [disabledCategories, setDisabledCategories] = useState<Set<EvidenceCategory>>(
    new Set()
  );
  const msgRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  const speechSupported = useSyncExternalStore(
    () => () => {},
    () => {
      const win = window as unknown as {
        SpeechRecognition?: unknown;
        webkitSpeechRecognition?: unknown;
      };
      return Boolean(win.SpeechRecognition || win.webkitSpeechRecognition);
    },
    () => false
  );

  useEffect(() => {
    if (!focusedMessageId) return;
    const el = msgRefs.current[focusedMessageId];
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [focusedMessageId]);

  const mergedSpans = useMemo<EvidenceSpan[]>(() => {
    if (!item) return [];
    const spans = [...(item.debug.evidenceSpans ?? [])];
    for (const q of item.ticket.sales_lead.evidence ?? []) {
      if (
        q &&
        !spans.some((s) => s.quote.toLowerCase() === q.toLowerCase())
      ) {
        spans.push({
          message_id: "m1",
          quote: q,
          category: "sales_lead",
          note: "Sales lead evidence",
        });
      }
    }
    return spans.filter((s) => !disabledCategories.has(s.category));
  }, [item, disabledCategories]);

  if (!item) {
    return (
      <section className="flex flex-1 items-center justify-center bg-[#09090B] text-xs text-zinc-500">
        Select a thread from the queue to inspect.
      </section>
    );
  }

  const { thread, ticket } = item;
  const channels = Array.from(new Set(thread.messages.map((m) => m.channel)));

  const toggleCategoryFilter = (cat: EvidenceCategory) => {
    setDisabledCategories((prev) => {
      const next = new Set(prev);
      if (next.has(cat)) next.delete(cat);
      else next.add(cat);
      return next;
    });
  };

  const handleVoiceDictation = () => {
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      setVoiceStatus(null);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }> }) => void) | null;
        onerror: ((e: { error?: string }) => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }> }) => void) | null;
        onerror: ((e: { error?: string }) => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      console.warn("[BayDesk:Voice] SpeechRecognition API unavailable in this browser.");
      setVoiceStatus("Voice dictation requires Chrome/Edge on HTTPS or localhost.");
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = "en-IN";
      rec.interimResults = true;
      rec.continuous = false;
      recognitionRef.current = rec;
      const baseText = noteInput.trim();
      console.info("[BayDesk:Voice] Starting SpeechRecognition (lang=en-IN)");
      setVoiceStatus("Listening (speak now)...");
      setIsListening(true);

      rec.onresult = (e) => {
        let combined = "";
        for (let i = 0; i < e.results.length; i++) {
          combined += e.results[i]?.[0]?.transcript ?? "";
        }
        const cleaned = combined.trim();
        console.debug("[BayDesk:Voice] Transcript update:", cleaned);
        if (cleaned) {
          setNoteInput(baseText ? `${baseText} ${cleaned}` : cleaned);
        }
      };
      rec.onerror = (e) => {
        setIsListening(false);
        recognitionRef.current = null;
        const code = e?.error ?? "unknown";
        console.warn("[BayDesk:Voice] SpeechRecognition error:", code, e);
        const msg =
          code === "not-allowed"
            ? "Microphone permission denied. Allow mic access in browser settings."
            : code === "no-speech"
            ? "No speech detected. Try speaking closer to the mic."
            : code === "network"
            ? "Browser speech service blocked/offline (common in Brave/Linux Chromium). Type note instead."
            : `Voice error: ${code}`;
        setVoiceStatus(msg);
      };
      rec.onend = () => {
        console.info("[BayDesk:Voice] SpeechRecognition ended.");
        setIsListening(false);
        recognitionRef.current = null;
        setVoiceStatus((prev) => (prev === "Listening (speak now)..." ? null : prev));
      };
      rec.start();
    } catch (err) {
      console.error("[BayDesk:Voice] Failed to start SpeechRecognition:", err);
      setIsListening(false);
      recognitionRef.current = null;
      setVoiceStatus("Could not start microphone.");
    }
  };

  const handleSubmitNote = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = noteInput.trim();
    if (!trimmed) return;
    onAddNote(trimmed);
    setNoteInput("");
  };

  return (
    <section className="flex min-w-0 flex-1 flex-col bg-[#09090B]">
      {/* Thread Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] bg-[#111114] px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs font-semibold text-zinc-100">
            {ticket.customer_id ?? "UNKNOWN_CUSTOMER"}
          </span>
          <span className="text-zinc-600">·</span>
          <span className="text-xs font-medium text-zinc-200">
            {ticket.vehicle.model ?? "Vehicle Unspecified"}
          </span>
          {ticket.vehicle.reg_number && (
            <span className="rounded border border-white/[0.1] bg-[#16161A] px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-emerald-300">
              {ticket.vehicle.reg_number}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 font-mono text-[11px] text-zinc-400">
          {channels.map((ch) => (
            <span
              key={ch}
              className="rounded border border-white/[0.08] bg-[#16161A] px-1.5 py-0.5 uppercase text-[10px] text-zinc-300"
            >
              {ch === "whatsapp" ? "WhatsApp" : "SMS"}
            </span>
          ))}
          <span title="Reference timestamp (thread.now)">now: {thread.now}</span>
        </div>
      </div>

      {/* Evidence Filter Legend */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-white/[0.08] bg-[#0C0C0F] px-4 py-1.5">
        <span className="mr-1 font-mono text-[10px] uppercase tracking-wider text-zinc-500">
          X-Ray:
        </span>
        {(Object.keys(CATEGORY_STYLES) as EvidenceCategory[]).map((cat) => {
          const style = CATEGORY_STYLES[cat];
          const hidden = disabledCategories.has(cat);
          const highlighted = activeCategory === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => toggleCategoryFilter(cat)}
              className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-[10px] font-medium transition-opacity ${
                hidden
                  ? "border-white/[0.06] bg-transparent text-zinc-600 opacity-50"
                  : highlighted
                  ? `${style.bg} ${style.border} ${style.text}`
                  : "border-white/[0.08] bg-[#111114] text-zinc-300 hover:border-white/[0.16]"
              }`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
              <span>{style.label}</span>
            </button>
          );
        })}
      </div>

      {/* Message Feed */}
      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {thread.messages.map((m) => {
          const isDealer = m.sender === "dealer";
          const isFocused = focusedMessageId === m.id;
          const segments = buildHighlightedSegments(m.text, mergedSpans);

          return (
            <div
              key={m.id}
              ref={(el) => {
                msgRefs.current[m.id] = el;
              }}
              className={`flex ${isDealer ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[82%] rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed transition-all duration-300 ${
                  isDealer
                    ? "border-emerald-500/20 bg-emerald-950/30 text-emerald-50"
                    : "border-white/[0.08] bg-[#16161A] text-zinc-100"
                } ${isFocused ? "ring-2 ring-sky-400/70 ring-offset-2 ring-offset-[#09090B]" : ""}`}
              >
                <div className="mb-1 flex flex-wrap items-center gap-2 font-mono text-[10px] text-zinc-400">
                  <span className="font-semibold uppercase text-zinc-300">
                    {m.sender}
                  </span>
                  <span className="rounded bg-white/[0.06] px-1 py-0.2 uppercase">
                    {m.channel === "whatsapp" ? "WA" : "SMS"}
                  </span>
                  {m.type === "voice_note_transcript" && (
                    <span className="inline-flex items-center gap-1 rounded bg-sky-400/15 px-1.5 py-0.2 text-sky-300">
                      <Mic className="h-2.5 w-2.5" />
                      voice note
                    </span>
                  )}
                  {m.type === "forwarded" && (
                    <span className="inline-flex items-center gap-1 rounded bg-violet-500/15 px-1.5 py-0.2 text-violet-300">
                      <Forward className="h-2.5 w-2.5" />
                      forwarded
                    </span>
                  )}
                  <span className="tabular-nums text-zinc-500">{m.ts}</span>
                </div>

                <p className="whitespace-pre-wrap break-words">
                  {segments.map((seg, idx) => {
                    if (!seg.span) return <span key={idx}>{seg.text}</span>;
                    const st = CATEGORY_STYLES[seg.span.category];
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => onCategorySelect(seg.span!.category)}
                        title={`${st.label}${seg.span.note ? `: ${seg.span.note}` : ""}`}
                        className={`inline rounded border-b px-1 text-left transition-colors ${st.bg} ${st.border} ${st.text}`}
                      >
                        {seg.text}
                      </button>
                    );
                  })}
                </p>
              </div>
            </div>
          );
        })}

        {localNotes.map((note) => (
          <div key={note.id} className="flex justify-end">
            <div className="max-w-[82%] rounded-xl border border-amber-400/30 bg-amber-400/10 px-3.5 py-2.5 text-xs text-amber-100">
              <div className="mb-1 flex items-center gap-2 font-mono text-[10px] text-amber-300">
                <span className="font-semibold uppercase">ADVISOR NOTE</span>
                <span>·</span>
                <span className="tabular-nums">{note.ts}</span>
              </div>
              <p>{note.text}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Bottom Advisor Note & Voice Bar */}
      <div className="border-t border-white/[0.08] bg-[#111114] px-4 py-2.5">
        {voiceStatus && (
          <div
            className={`mb-2 flex items-center justify-between rounded border px-2.5 py-1 font-mono text-[10px] ${
              isListening
                ? "border-rose-500/40 bg-rose-500/10 text-rose-200"
                : "border-amber-400/30 bg-amber-400/10 text-amber-200"
            }`}
          >
            <span>{voiceStatus}</span>
            <button
              type="button"
              onClick={() => setVoiceStatus(null)}
              className="ml-2 text-zinc-400 hover:text-zinc-100"
            >
              dismiss
            </button>
          </div>
        )}
        <form onSubmit={handleSubmitNote} className="flex items-center gap-2">
          <input
            type="text"
            value={noteInput}
            onChange={(e) => setNoteInput(e.target.value)}
            placeholder="Log advisor handover note or reply draft..."
            className="flex-1 rounded-md border border-white/[0.08] bg-[#09090B] px-3 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-white/[0.2] focus:outline-none"
          />
          <button
            type="button"
            onClick={handleVoiceDictation}
            title={
              !speechSupported
                ? "SpeechRecognition not available in this browser"
                : isListening
                ? "Stop dictation"
                : "Dictate advisor note (en-IN)"
            }
            className={`inline-flex h-8 w-8 items-center justify-center rounded-md border text-xs transition-colors ${
              !speechSupported
                ? "border-white/[0.08] bg-[#16161A] text-zinc-500 hover:border-white/[0.16]"
                : isListening
                ? "animate-pulse border-rose-500/60 bg-rose-500/20 text-rose-300"
                : "border-white/[0.1] bg-[#16161A] text-zinc-300 hover:border-white/[0.2]"
            }`}
          >
            {speechSupported ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
          </button>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.12] bg-[#16161A] px-3 py-1.5 text-xs font-medium text-zinc-100 transition-colors hover:border-white/[0.24] hover:bg-zinc-800"
          >
            <Send className="h-3 w-3" />
            <span>Log Note</span>
          </button>
        </form>
      </div>
    </section>
  );
}
