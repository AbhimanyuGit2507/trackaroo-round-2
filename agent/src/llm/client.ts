import { config, type AppConfig } from "../config.js";
import { parseRetryAfterMs, RateLimiter, sleep } from "./rateLimiter.js";

export interface LlmMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface LlmCallResult {
  content: string;
  modelUsed: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  latencyMs: number;
  retries: number;
}

const MAX_ATTEMPTS = 6;
const PER_CALL_TIMEOUT_MS = 28_000;
const FALLBACK_COOLDOWN_THRESHOLD_MS = 45_000;

export class LlmClient {
  private readonly limiter: RateLimiter;

  constructor(private readonly cfg: AppConfig = config) {
    this.limiter = new RateLimiter(cfg.LLM_MAX_CONCURRENCY);
  }

  public async completeJson(
    messages: LlmMessage[],
    masterSignal?: AbortSignal
  ): Promise<LlmCallResult> {
    let lastError: unknown;
    const primaryModel = this.cfg.LLM_MODEL;
    const fallbackModels = this.cfg.RESOLVED_FALLBACK_MODELS;
    const keys = [this.cfg.LLM_API_KEY, this.cfg.LLM_FALLBACK_API_KEY]
      .map((k) => k.trim())
      .filter(Boolean);
    const keyList = keys.length > 0 ? keys : [""];

    // Ordered candidates: [primaryModel, ...fallbackModels] across available keys
    const allModels = [primaryModel, ...fallbackModels];
    const candidates: Array<{ model: string; keyIndex: number; apiKey: string; bucket: string }> = [];
    for (const m of allModels) {
      for (let ki = 0; ki < keyList.length; ki++) {
        candidates.push({
          model: m,
          keyIndex: ki,
          apiKey: keyList[ki],
          bucket: `${m}#k${ki}`,
        });
      }
    }

    const pickCandidate = (excludeIdx = -1): number => {
      const available = candidates.findIndex(
        (c, idx) =>
          idx !== excludeIdx &&
          this.limiter.getRemainingCooldownMs(c.bucket) <= FALLBACK_COOLDOWN_THRESHOLD_MS
      );
      if (available !== -1) return available;

      // All candidates are in long cooldown: pick the one with shortest remaining cooldown
      let bestIdx = excludeIdx !== -1 ? (excludeIdx + 1) % candidates.length : 0;
      let bestCd = Infinity;
      for (let idx = 0; idx < candidates.length; idx++) {
        if (idx === excludeIdx && candidates.length > 1) continue;
        const cd = this.limiter.getRemainingCooldownMs(candidates[idx].bucket);
        if (cd < bestCd) {
          bestCd = cd;
          bestIdx = idx;
        }
      }
      return bestIdx;
    };

    let candIdx = pickCandidate();

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      const cand = candidates[candIdx];
      const started = Date.now();

      try {
        const result = await this.limiter.run(
          cand.bucket,
          () => this.dispatchOnce(cand.model, cand.apiKey, cand.bucket, messages, masterSignal),
          masterSignal
        );
        return {
          ...result,
          modelUsed: cand.model,
          latencyMs: Date.now() - started,
          retries: attempt - 1,
        };
      } catch (err) {
        lastError = err;
        if (masterSignal?.aborted) throw err;

        const retryInfo = classifyLlmError(err);
        if (!retryInfo.retryable || attempt === MAX_ATTEMPTS) {
          throw err;
        }

        const rawBackoffMs =
          retryInfo.retryAfterMs ?? Math.min(12_000, 1500 * 2 ** (attempt - 1));
        const cappedBackoffMs = Math.min(35_000, rawBackoffMs);

        if (retryInfo.isModelNotFound) {
          this.limiter.setCooldown(cand.bucket, 86_400_000);
          if (candidates.length > 1) {
            const nextIdx = pickCandidate(candIdx);
            if (nextIdx !== candIdx) {
              console.warn(
                `[llm] Model unavailable (${cand.model}, HTTP 404) -> rotating to ${candidates[nextIdx].model}`
              );
              candIdx = nextIdx;
              await sleep(100, masterSignal);
              continue;
            }
          }
        }

        if (retryInfo.isRateLimit) {
          const isDailyCap =
            retryInfo.isDailyCap || rawBackoffMs > FALLBACK_COOLDOWN_THRESHOLD_MS;
          const cooldownMs = isDailyCap
            ? Math.max(rawBackoffMs, 300_000)
            : rawBackoffMs;
          this.limiter.setCooldown(cand.bucket, cooldownMs);

          // Immediately rotate to next available model/key if daily cap or long cooldown hit
          if (candidates.length > 1 && (isDailyCap || attempt >= 2)) {
            const nextIdx = pickCandidate(candIdx);
            if (nextIdx !== candIdx) {
              candIdx = nextIdx;
              await sleep(250, masterSignal);
              continue;
            }
          }
        }

        const jitter = Math.floor(Math.random() * 400);
        await sleep(cappedBackoffMs + jitter, masterSignal);
      }
    }

    throw lastError ?? new Error("LLM call failed after retries");
  }

  private async dispatchOnce(
    model: string,
    apiKey: string,
    bucket: string,
    messages: LlmMessage[],
    masterSignal?: AbortSignal
  ): Promise<Omit<LlmCallResult, "modelUsed" | "latencyMs" | "retries">> {
    const timeoutSignal = AbortSignal.timeout(PER_CALL_TIMEOUT_MS);
    const signal = masterSignal
      ? AbortSignal.any([masterSignal, timeoutSignal])
      : timeoutSignal;

    if (this.cfg.LLM_PROVIDER === "gemini") {
      return this.callGemini(model, apiKey, messages, signal);
    }
    return this.callOpenAiCompatible(model, apiKey, bucket, messages, signal);
  }

  private async callOpenAiCompatible(
    model: string,
    apiKey: string,
    bucket: string,
    messages: LlmMessage[],
    signal: AbortSignal
  ): Promise<Omit<LlmCallResult, "modelUsed" | "latencyMs" | "retries">> {
    const endpoint = this.getOpenAiEndpoint();
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };

    if (apiKey) {
      headers.Authorization = `Bearer ${apiKey}`;
    }
    if (this.cfg.LLM_PROVIDER === "openrouter") {
      headers["HTTP-Referer"] = "https://github.com/trackaroo-service-desk-agent";
      headers["X-Title"] = "Trackaroo Service Desk Agent";
    }

    const payload: Record<string, unknown> = {
      model,
      messages,
      temperature: 0,
      response_format: { type: "json_object" },
    };

    if (this.cfg.LLM_PROVIDER === "groq" && model.includes("qwen3")) {
      payload.reasoning_effort = "none";
    }


    const response = await fetch(endpoint, {
      method: "POST",
      headers,
      signal,
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const body = await response.text().catch(() => "");
      if (response.status === 429) {
        const retryAfter = response.headers.get("retry-after") ?? "-";
        const remTok = response.headers.get("x-ratelimit-remaining-tokens") ?? "-";
        console.warn(
          `[llm] 429 (${model}) retry-after=${retryAfter} remaining-tokens=${remTok}: ${body.slice(0, 200)}`
        );
      }
      const isDailyCap = /tokens per day|\bTPD\b/i.test(body);
      throw new HttpStatusError(
        `LLM ${this.cfg.LLM_PROVIDER} (${model}) HTTP ${response.status}: ${body.slice(0, 300)}`,
        response.status,
        parseRetryAfterMs(response.headers.get("retry-after")),
        isDailyCap
      );
    }

    // Proactive TPM pacing when Groq's remaining-tokens header drops low
    const remTokHeader = response.headers.get("x-ratelimit-remaining-tokens");
    if (remTokHeader !== null) {
      const remTok = Number(remTokHeader);
      if (Number.isFinite(remTok) && remTok < 3500) {
        const resetHeader = response.headers.get("x-ratelimit-reset-tokens");
        const resetMs = parseResetDurationMs(resetHeader) ?? 4000;
        this.limiter.setCooldown(bucket, Math.min(15_000, Math.max(1000, resetMs)));
      }
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: {
        prompt_tokens?: number;
        completion_tokens?: number;
        total_tokens?: number;
      };
    };

    const content = data.choices?.[0]?.message?.content?.trim() ?? "";
    if (!content) {
      throw new Error(`Empty response content from ${this.cfg.LLM_PROVIDER} (${model})`);
    }

    const promptTokens = data.usage?.prompt_tokens ?? 0;
    const completionTokens = data.usage?.completion_tokens ?? 0;
    const totalTokens = data.usage?.total_tokens ?? promptTokens + completionTokens;

    return { content, promptTokens, completionTokens, totalTokens };
  }

  private async callGemini(
    model: string,
    apiKey: string,
    messages: LlmMessage[],
    signal: AbortSignal
  ): Promise<Omit<LlmCallResult, "modelUsed" | "latencyMs" | "retries">> {
    const systemText = messages
      .filter((m) => m.role === "system")
      .map((m) => m.content)
      .join("\n\n");

    const contents = messages
      .filter((m) => m.role !== "system")
      .map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      }));

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal,
      body: JSON.stringify({
        ...(systemText ? { systemInstruction: { parts: [{ text: systemText }] } } : {}),
        contents,
        generationConfig: {
          temperature: 0,
          responseMimeType: "application/json",
        },
      }),
    });

    if (!response.ok) {
      const body = await response.text().catch(() => "");
      if (response.status === 429) {
        console.warn(`[llm] Gemini 429 (${model}): ${body.slice(0, 200)}`);
      }
      throw new HttpStatusError(
        `Gemini (${model}) HTTP ${response.status}: ${body.slice(0, 300)}`,
        response.status,
        parseRetryAfterMs(response.headers.get("retry-after"))
      );
    }

    const data = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      usageMetadata?: {
        promptTokenCount?: number;
        candidatesTokenCount?: number;
        totalTokenCount?: number;
      };
    };

    const content =
      data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("").trim() ?? "";

    if (!content) {
      throw new Error(`Empty response content from Gemini (${model})`);
    }

    const promptTokens = data.usageMetadata?.promptTokenCount ?? 0;
    const completionTokens = data.usageMetadata?.candidatesTokenCount ?? 0;
    const totalTokens = data.usageMetadata?.totalTokenCount ?? promptTokens + completionTokens;

    return { content, promptTokens, completionTokens, totalTokens };
  }

  private getOpenAiEndpoint(): string {
    switch (this.cfg.LLM_PROVIDER) {
      case "groq":
        return "https://api.groq.com/openai/v1/chat/completions";
      case "openrouter":
        return "https://openrouter.ai/api/v1/chat/completions";
      case "ollama":
        return `${this.cfg.OLLAMA_BASE_URL.replace(/\/$/, "")}/v1/chat/completions`;
      default:
        throw new Error(`Unsupported OpenAI-compatible provider: ${this.cfg.LLM_PROVIDER}`);
    }
  }
}

class HttpStatusError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly retryAfterMs: number | null,
    public readonly isDailyCap: boolean = false
  ) {
    super(message);
    this.name = "HttpStatusError";
  }
}

function classifyLlmError(err: unknown): {
  retryable: boolean;
  isRateLimit: boolean;
  isDailyCap: boolean;
  isModelNotFound: boolean;
  retryAfterMs: number | null;
} {
  if (err instanceof HttpStatusError) {
    if (err.status === 404) {
      return {
        retryable: true,
        isRateLimit: false,
        isDailyCap: false,
        isModelNotFound: true,
        retryAfterMs: null,
      };
    }
    if (err.status === 429) {
      return {
        retryable: true,
        isRateLimit: true,
        isDailyCap: err.isDailyCap,
        isModelNotFound: false,
        retryAfterMs: err.retryAfterMs,
      };
    }
    if (err.status >= 500 || err.status === 408) {
      return {
        retryable: true,
        isRateLimit: false,
        isDailyCap: false,
        isModelNotFound: false,
        retryAfterMs: err.retryAfterMs,
      };
    }
    return {
      retryable: false,
      isRateLimit: false,
      isDailyCap: false,
      isModelNotFound: false,
      retryAfterMs: null,
    };
  }
  return {
    retryable: true,
    isRateLimit: false,
    isDailyCap: false,
    isModelNotFound: false,
    retryAfterMs: null,
  };
}

function parseResetDurationMs(header: string | null): number | null {
  if (!header) return null;
  const trimmed = header.trim();
  const minSec = trimmed.match(/^(?:(\d+)m)?([\d.]+)s$/i);
  if (minSec) {
    const mins = minSec[1] ? Number(minSec[1]) : 0;
    const secs = Number(minSec[2]);
    if (Number.isFinite(mins) && Number.isFinite(secs)) {
      return Math.ceil((mins * 60 + secs) * 1000);
    }
  }
  const ms = trimmed.match(/^([\d.]+)ms$/i);
  if (ms) {
    const val = Number(ms[1]);
    return Number.isFinite(val) ? Math.ceil(val) : null;
  }
  return null;
}

export const llmClient = new LlmClient();