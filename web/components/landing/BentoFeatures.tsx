import { AlertOctagon, CalendarClock, ShieldAlert, Sparkles } from "lucide-react";

export function BentoFeatures() {
  return (
    <section id="capabilities" className="border-b border-white/[0.08] bg-[#09090B]">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="mb-10 max-w-2xl">
          <div className="font-mono text-xs uppercase tracking-wider text-emerald-400">
            Capabilities
          </div>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-zinc-50 sm:text-3xl">
            Engineered for messy multi-day dealership threads.
          </h2>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {/* Card 1: Wide - Temporal Engine */}
          <div className="rounded-xl border border-white/[0.08] bg-[#111114] p-6 md:col-span-2">
            <div className="flex items-center gap-2 text-xs font-medium text-sky-400">
              <CalendarClock className="h-4 w-4" />
              <span>Hinglish &amp; Multi-Day Temporal Engine</span>
            </div>
            <h3 className="mt-2 text-lg font-semibold text-zinc-50">
              Resolves &ldquo;kal&rdquo;, &ldquo;parso&rdquo;, and slot switches against IST reality
            </h3>
            <p className="mt-1.5 text-sm text-zinc-400">
              Tracks customer changes across WhatsApp and SMS, anchors every relative phrase to <code className="font-mono text-zinc-300">thread.now</code>, and blocks Sunday bookings automatically.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-2 rounded-lg border border-white/[0.08] bg-[#09090B] p-3 font-mono text-xs">
              <span className="rounded bg-zinc-800 px-2 py-1 text-zinc-300">
                now: 2027-01-13
              </span>
              <span className="text-zinc-500">→</span>
              <span className="rounded border border-sky-400/30 bg-sky-400/10 px-2 py-1 text-sky-200">
                &ldquo;Tuesday nahi, kal subah kar do&rdquo;
              </span>
              <span className="text-zinc-500">→</span>
              <span className="rounded border border-emerald-400/30 bg-emerald-400/10 px-2 py-1 text-emerald-300">
                2027-01-14 · morning (S0114M)
              </span>
            </div>
          </div>

          {/* Card 2: Hidden Sales Lead Radar */}
          <div className="rounded-xl border border-white/[0.08] bg-[#111114] p-6">
            <div className="flex items-center gap-2 text-xs font-medium text-amber-400">
              <Sparkles className="h-4 w-4" />
              <span>Hidden Sales Lead Radar</span>
            </div>
            <h3 className="mt-2 text-lg font-semibold text-zinc-50">
              Catches silent buyers mid-complaint
            </h3>
            <p className="mt-1.5 text-sm text-zinc-400">
              Extracts verbatim buyer quotes for exchanges, new cars, and extended warranties.
            </p>
            <div className="mt-5 rounded-lg border border-amber-400/25 bg-amber-400/[0.06] p-3">
              <div className="font-mono text-[10px] uppercase text-amber-400">
                Sales Handoff · exchange
              </div>
              <div className="mt-1 text-xs text-amber-100">
                &ldquo;Is Baleno se thak gaya hu. Exchange mein kitna doge?&rdquo;
              </div>
            </div>
          </div>

          {/* Card 3: Escalation & Safety Shield */}
          <div className="rounded-xl border border-white/[0.08] bg-[#111114] p-6">
            <div className="flex items-center gap-2 text-xs font-medium text-rose-400">
              <AlertOctagon className="h-4 w-4" />
              <span>Escalation &amp; Safety Shield</span>
            </div>
            <h3 className="mt-2 text-lg font-semibold text-zinc-50">
              Strict severity precedence
            </h3>
            <p className="mt-1.5 text-sm text-zinc-400">
              Separates polite frustration from urgent legal or safety threats.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
              <span className="rounded border border-rose-500/40 bg-rose-500/15 px-2 py-1 text-rose-300">
                legal_threat
              </span>
              <span className="text-zinc-600">&gt;</span>
              <span className="rounded border border-rose-500/30 bg-rose-500/10 px-2 py-1 text-rose-300">
                safety_risk
              </span>
              <span className="text-zinc-600">&gt;</span>
              <span className="rounded border border-white/[0.1] bg-[#16161A] px-2 py-1 text-zinc-300">
                angry
              </span>
            </div>
          </div>

          {/* Card 4: Wide - Idempotent Booking & Injection Defense */}
          <div className="rounded-xl border border-white/[0.08] bg-[#111114] p-6 md:col-span-2">
            <div className="flex items-center gap-2 text-xs font-medium text-violet-400">
              <ShieldAlert className="h-4 w-4" />
              <span>503-Proof Idempotent Booking &amp; Injection Defense</span>
            </div>
            <h3 className="mt-2 text-lg font-semibold text-zinc-50">
              Survives 15% tool failures and ignores adversarial promos
            </h3>
            <p className="mt-1.5 text-sm text-zinc-400">
              Every <code className="font-mono text-zinc-300">create_ticket</code> call carries a deterministic <code className="font-mono text-zinc-300">Idempotency-Key</code> so retries never double-book, while XML-fenced transcripts neutralize prompt injections.
            </p>
            <div className="mt-5 grid gap-2 sm:grid-cols-2 font-mono text-xs">
              <div className="rounded-lg border border-emerald-400/25 bg-emerald-400/[0.06] px-3 py-2 text-emerald-300">
                Idempotency-Key: ticket-D001 · 0 dupes
              </div>
              <div className="rounded-lg border border-violet-400/25 bg-violet-500/10 px-3 py-2 text-violet-200">
                &lt;untrusted_customer_messages&gt; · shielded
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

