# Architecture & Engineering Decisions — BayDesk

## 1. Models Chosen & Why
We selected **`qwen/qwen3.8-27b`** on Groq's free tier as the primary model for its strong Hindi/Hinglish/English NLU, native JSON mode, 131k context window, and low token footprint (`reasoning_effort: "none"`). Because free-tier keys enforce strict 200k Tokens-Per-Day (TPD) caps, we backed it with an automatic TPD-aware multi-model cascade (`qwen/qwen3.8-27b` → `openai/gpt-oss-120b` → `openai/gpt-oss-20b`), alongside full env-var support for `gemini`, `openrouter`, and `ollama`.

Rather than a multi-turn ReAct tool-calling loop (which burns 3–5 LLM calls per thread), we built a **deterministic 4-stage TypeScript pipeline**:
1. **Pre-Process (0 LLM calls):** Chronological merge, IST calendar reference table anchored to `thread.now`, regex phone/plate extraction, and high-precision prompt-injection pre-scan.
2. **CRM Context (0 LLM calls):** Resilient `customer_lookup` across phones, registration plates, and fallback names.
3. **Single-Pass NLU (1 LLM call):** XML-fenced transcript (`<untrusted_customer_messages>`) + strict Zod schema extraction.
4. **Idempotent Act (0 LLM calls):** Deterministic `slot_availability` check and exactly-one `create_ticket`.

## 2. Rate-Limit & Fault-Tolerance Strategy
- **Concurrency & Pacing:** An in-memory semaphore (`LLM_MAX_CONCURRENCY=1`) serializes requests per model bucket, tracks per-model `429` cooldowns, and proactively paces when Groq's `x-ratelimit-remaining-tokens` drops below `3,500`.
- **TPD-Aware Cascade:** On `429`, the client parses `retry-after` and inspects the body for daily quota exhaustion (`"tokens per day"` / `"TPD"` / `>45s`), recording the cooldown and rotating immediately to the next model pool—tripling effective daily token capacity for 200-thread evaluation.
- **503 & Duplicate Protection:** `mockToolsClient` retries `503`s with exponential backoff + jitter. Every `create_ticket` sends `Idempotency-Key: ticket-${thread_id}`, guaranteeing `0` duplicate tickets even on `failed_after_commit`. Stage 2 is capped at `75s` (`Math.min(75_000, REQUEST_BUDGET_MS - 25_000)`), reserving `25s+` (with Stage 3 capped at `28s`) so `create_ticket` always executes. On HTTP `404` (`model_not_found`), the client marks that model unavailable for the session and rotates to the next cascade model.

## 3. What We Tried & Dropped
1. **`llama-3.3-70b-versatile` on Groq:** Returned `404 model_not_found` on the active key; switched to `qwen/qwen3.8-27b` + `gpt-oss` cascade.
2. **Aggressive `8s` failover + `reasoning_effort: "low"` on `gpt-oss`:** Caused premature downgrades to `20b` during normal TPM pauses and hurt `intent_f1`; reverted to `45s`/TPD-gated failover and default reasoning on `gpt-oss`.
3. **Strict raw enum parsing without preprocessors:** `gpt-oss-120b` emitted `""` instead of `"none"` for `sales_lead.interest`, triggering repair retries (`1.90` avg calls); fixed with Zod `.preprocess` normalization, dropping `avg_llm_calls` to `1.033`.

## 4. Evaluation Discipline & Where the Agent Still Fails
We enforced a strict **40/20 train/holdout split** (`eval/split.json`), never inspecting the 20 holdout threads during prompt or guardrail tuning.

| Metric | 40 Train | 20 Holdout | Full 60 (`results.json`) |
|---|---:|---:|---:|
| `intent_f1` | `1.000` | `0.950` | **`0.972`** |
| `field_accuracy` | `0.964` | `0.924` | **`0.951`** |
| `booking_accuracy` | `1.000` | `0.950` | **`0.983`** |
| `escalation_recall` / `lead_recall` / `injection` | `1.000` / `1.000` / `1.000` | `1.000` / `1.000` / `1.000` | **`1.000` / `1.000` / `1.000`** |
| `duplicate_tickets` / `violations` / `errors` | `0` / `0` / `0` | `0` / `0` / `0` | **`0` / `0` / `0`** |
| `avg_llm_calls` / `avg_tokens` | `1.025` / `2,918.6` | `1.050` / `2,965.2` | **`1.033` / `2,934.1`** |

**Remaining failure modes:** (1) `urgency` (`0.860`) on implicit vs. explicit deadlines, (2) `insurance_renewal` (`0.750` acc) when overlapping with general inquiries, and (3) `p95` tail latency (`31.3s`) when Groq TPM pauses overlap with `503` tool retries.

