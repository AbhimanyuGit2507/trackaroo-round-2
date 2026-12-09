import "dotenv/config";
import { z } from "zod";

const EnvSchema = z.object({
  PORT: z.coerce.number().int().positive().default(8000),
  LLM_PROVIDER: z
    .enum(["groq", "gemini", "openrouter", "ollama"])
    .default("groq"),
  LLM_MODEL: z.string().min(1).default("qwen/qwen3.8-27b"),
  LLM_FALLBACK_MODELS: z.string().optional(),
  LLM_API_KEY: z.string().default(""),
  LLM_FALLBACK_API_KEY: z.string().default(""),
  OLLAMA_BASE_URL: z.string().url().default("http://host.docker.internal:11434"),
  MOCK_TOOLS_URL: z.string().url().default("http://localhost:8081"),
  LLM_MAX_CONCURRENCY: z.coerce.number().int().min(1).max(10).default(1),
  REQUEST_BUDGET_MS: z.coerce.number().int().min(10_000).max(118_000).default(112_000),
});

export type AppConfig = z.infer<typeof EnvSchema> & {
  RESOLVED_FALLBACK_MODELS: string[];
};

const GROQ_CASCADE_ORDER = [
  "qwen/qwen3.8-27b",
  "openai/gpt-oss-120b",
  "openai/gpt-oss-20b",
];

export function loadConfig(): AppConfig {
  const parsed = EnvSchema.safeParse(process.env);
  if (!parsed.success) {
    console.error("Invalid environment configuration:", parsed.error.flatten().fieldErrors);
    process.exit(1);
  }

  const cfg = parsed.data;
  if (cfg.LLM_PROVIDER !== "ollama" && !cfg.LLM_API_KEY) {
    console.warn(
      `[config] Warning: LLM_API_KEY is empty for provider "${cfg.LLM_PROVIDER}". Requests will fail until provided.`
    );
  }

  const explicitFallbacks = cfg.LLM_FALLBACK_MODELS
    ? cfg.LLM_FALLBACK_MODELS.split(",")
        .map((s) => s.trim())
        .filter((s) => s.length > 0 && s !== cfg.LLM_MODEL)
    : null;

  const defaultGroqFallbacks =
    cfg.LLM_PROVIDER === "groq"
      ? GROQ_CASCADE_ORDER.filter((m) => m !== cfg.LLM_MODEL)
      : [];

  return {
    ...cfg,
    RESOLVED_FALLBACK_MODELS: explicitFallbacks ?? defaultGroqFallbacks,
  };
}

export const config = loadConfig();