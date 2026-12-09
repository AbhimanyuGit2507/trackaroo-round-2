"use client";

import Link from "next/link";
import { ArrowRight, Code2 } from "lucide-react";

export function Navbar() {
  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-[#09090B]/80 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5 group">
          <span className="flex h-7 w-7 items-center justify-center rounded-md border border-white/[0.14] bg-[#111114] text-emerald-400 transition-colors group-hover:border-emerald-400/40">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              className="h-4 w-4"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M4 17V7l8-4 8 4v10l-8 4-8-4Z" />
              <path d="M9 12h6" />
              <path d="M12 9v6" />
            </svg>
          </span>
          <span className="text-sm font-semibold tracking-tight text-zinc-50">
            BayDesk
          </span>
          <span className="rounded border border-white/[0.08] bg-[#111114] px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
            v1.0
          </span>
        </Link>

        <nav className="hidden items-center gap-6 text-xs font-medium text-zinc-400 md:flex">
          <a href="#capabilities" className="transition-colors hover:text-zinc-100">
            Capabilities
          </a>
          <a href="#architecture" className="transition-colors hover:text-zinc-100">
            Architecture
          </a>
          <a href="#benchmarks" className="transition-colors hover:text-zinc-100">
            Benchmarks
          </a>
        </nav>

        <div className="flex items-center gap-3">
          <a
            href="https://github.com/AbhimanyuGit2507/trackaroo-round-2"
            target="_blank"
            rel="noreferrer"
            className="hidden items-center gap-1.5 rounded-md border border-white/[0.08] bg-[#111114] px-2.5 py-1.5 text-xs text-zinc-300 transition-colors hover:border-white/[0.16] hover:text-white sm:inline-flex"
          >
            <Code2 className="h-3.5 w-3.5" />
            <span>Repo</span>
          </a>
          <Link
            href="/app"
            className="inline-flex items-center gap-1.5 rounded-md bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-950 transition-colors hover:bg-zinc-200"
          >
            <span>Launch Cockpit</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </header>
  );
}
