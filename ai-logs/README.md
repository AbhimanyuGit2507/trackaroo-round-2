# AI Engineering & Session Logs

This directory documents how the BayDesk Service Desk Agent and Advisor Cockpit were designed, debugged, and verified.

## Session Structure
1. **Repository Scaffolding & Starter Kit Audit:** Cloned the starter kit, verified `mock-tools` (`15%` 503 fault injection, `1–3s` latency), and created a deterministic `40/20` train/holdout split (`eval/split.json`) before reading any labels.
2. **Backend Pipeline & Evaluation Debugging:** Built and iterated on the 4-stage TypeScript pipeline (`agent/src/`), diagnosing and fixing rate-limit and schema-validation bottlenecks on the 40-thread `train` split only before unlocking the 20-thread `holdout` and full 60-thread `results.json`.
3. **Frontend & Pre-Submission Audit:** Built the BayDesk landing page (`/`) and keyboard-first 3-pane Service Advisor Cockpit (`/app`) wired to 15 real inspected threads (`web/public/demo-tickets.json`) and `results.json`, then verified `docker compose up -d --build` end-to-end.

## Key Engineering Decisions Directed by Me
- **Node.js / TypeScript + Zod Architecture:** Selected TypeScript + Express + strict Zod validation (`ticket.schema.json`) with a deterministic 4-stage pipeline (`0` LLM calls for CRM lookup, IST calendar grounding, slot checking, and idempotent ticket creation) instead of a multi-turn ReAct loop.
- **Strict 40/20 Holdout Discipline:** Locked 20 threads in `eval/split.json` (`holdout`) untouched during all prompt and guardrail iterations so final numbers (`0.972` Intent F1 full / `0.950` holdout) reflect genuine generalization.
- **Diagnosing the Call-1 Empty-String Enum Loop:** Isolated why `avg_llm_calls` spiked to `1.45–1.90` (models emitting `sales_lead.interest: ""` instead of `"none"`), and fixed it via Zod `.preprocess` normalization + prompt clarification, dropping `avg_llm_calls` to `1.033`.
- **TPD-Aware & 404-Resilient Multi-Model Groq Cascade:** Replaced the single-model setup with `qwen/qwen3.8-27b` primary + automatic `openai/gpt-oss-120b` → `openai/gpt-oss-20b` rotation on `429` TPD exhaustion or `404` model unavailability, enabling a single free-tier key to survive 200+ threads.

