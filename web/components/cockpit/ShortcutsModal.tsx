"use client";

import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUTS = [
  { keys: ["J", "↓"], desc: "Next ticket in filtered queue" },
  { keys: ["K", "↑"], desc: "Previous ticket in filtered queue" },
  { keys: ["/"], desc: "Focus queue search" },
  { keys: ["E"], desc: "One-click Human Handover / Escalate" },
  { keys: ["S"], desc: "Send to Sales Team" },
  { keys: ["A"], desc: "Approve Slot / Booking" },
  { keys: ["L"], desc: "Open Live Thread Playground" },
  { keys: ["?"], desc: "Toggle Keyboard Shortcuts" },
  { keys: ["Esc"], desc: "Close modal or clear search focus" },
];

export function ShortcutsModal({ open, onClose }: ShortcutsModalProps) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-xl border border-white/[0.12] bg-[#111114] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3">
              <h2 className="text-sm font-semibold text-zinc-100">
                Keyboard Shortcuts
              </h2>
              <button
                type="button"
                onClick={onClose}
                className="rounded p-1 text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="divide-y divide-white/[0.06] p-2">
              {SHORTCUTS.map((s) => (
                <div
                  key={s.desc}
                  className="flex items-center justify-between px-2 py-2 text-xs"
                >
                  <span className="text-zinc-300">{s.desc}</span>
                  <div className="flex items-center gap-1">
                    {s.keys.map((k) => (
                      <kbd
                        key={k}
                        className="rounded border border-white/[0.12] bg-[#16161A] px-1.5 py-0.5 font-mono text-[10px] text-zinc-200"
                      >
                        {k}
                      </kbd>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

