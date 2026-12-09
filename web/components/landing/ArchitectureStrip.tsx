export function ArchitectureStrip() {
  const stages = [
    {
      step: "01 · Pre-Process",
      calls: "0 LLM calls",
      desc: "Chronological merge, IST calendar table, regex plate & phone extraction, deterministic injection pre-scan.",
    },
    {
      step: "02 · CRM Context",
      calls: "0 LLM calls",
      desc: "Resilient customer_lookup across phones, reg plates, and names with exponential backoff + jitter.",
    },
    {
      step: "03 · Single-Pass NLU",
      calls: "1 LLM call",
      desc: "Strict JSON extraction, Zod schema validation, and TPD-aware multi-model 429 cascade.",
    },
    {
      step: "04 · Idempotent Act",
      calls: "0 LLM calls",
      desc: "Deterministic slot_availability verification and exactly-one create_ticket with Idempotency-Key.",
    },
  ];

  return (
    <section id="architecture" className="border-b border-white/[0.08] bg-[#09090B]">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="mb-10 max-w-2xl">
          <div className="font-mono text-xs uppercase tracking-wider text-sky-400">
            Architecture
          </div>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-zinc-50 sm:text-3xl">
            4-stage deterministic pipeline. ~1.0 LLM call per thread.
          </h2>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {stages.map((s) => (
            <div
              key={s.step}
              className="flex flex-col justify-between rounded-xl border border-white/[0.08] bg-[#111114] p-5"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-zinc-100">
                    {s.step}
                  </span>
                  <span className="rounded border border-white/[0.08] bg-[#16161A] px-2 py-0.5 font-mono text-[10px] text-emerald-400">
                    {s.calls}
                  </span>
                </div>
                <p className="mt-3 text-xs leading-relaxed text-zinc-400">{s.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

