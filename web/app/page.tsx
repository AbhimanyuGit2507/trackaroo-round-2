import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Navbar } from "@/components/landing/Navbar";
import { HeroSimulator } from "@/components/landing/HeroSimulator";
import { BenchmarksSection } from "@/components/landing/BenchmarksSection";
import { BentoFeatures } from "@/components/landing/BentoFeatures";
import { ArchitectureStrip } from "@/components/landing/ArchitectureStrip";

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-[#09090B] text-zinc-100">
      <Navbar />
      <main>
        <HeroSimulator />
        <BenchmarksSection />
        <BentoFeatures />
        <ArchitectureStrip />

        {/* Bottom CTA */}
        <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <div className="flex flex-col items-start justify-between gap-6 rounded-xl border border-white/[0.1] bg-[#111114] p-8 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-xl font-semibold tracking-tight text-zinc-50 sm:text-2xl">
                See how a Service Advisor clears 300 threads without touching a mouse.
              </h2>
              <p className="mt-1.5 text-sm text-zinc-400">
                Keyboard-first 3-pane cockpit with inline evidence X-ray and live agent execution.
              </p>
            </div>
            <Link
              href="/app"
              className="inline-flex shrink-0 items-center gap-2 rounded-md bg-zinc-50 px-4 py-2.5 text-sm font-medium text-zinc-950 transition-colors hover:bg-zinc-200"
            >
              <span>Open Advisor Cockpit (/app)</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-white/[0.08] py-8">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 text-xs text-zinc-500 sm:flex-row sm:px-6">
          <span>BayDesk · Autonomous Service Desk for Indian Car Dealerships</span>
          <span className="font-mono">Sharma Motors Service · Bengaluru</span>
        </div>
      </footer>
    </div>
  );
}
