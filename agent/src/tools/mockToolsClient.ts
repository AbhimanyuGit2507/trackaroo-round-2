import { config } from "../config.js";
import { sleep } from "../llm/rateLimiter.js";

export type SlotWindow = "morning" | "afternoon" | "evening";

export interface SlotInfo {
  slot_id: string;
  date: string;
  window: SlotWindow;
  available: boolean;
  remaining: number;
}

export interface CreateTicketPayload {
  thread_id: string;
  customer_id: string | null;
  intent: string;
  slot_id: string | null;
  summary: string;
  escalate: boolean;
}

export interface CreateTicketResponse {
  ticket_id: string;
  slot_id: string | null;
  status: string;
}

export interface ToolTelemetry {
  calls: number;
  retries: number;
  failuresRecovered: number;
}

const MAX_TOOL_ATTEMPTS = 6;
const PER_ATTEMPT_TIMEOUT_MS = 8_000;

export class MockToolsClient {
  private readonly baseUrl: string;

  constructor(baseUrl: string = config.MOCK_TOOLS_URL) {
    this.baseUrl = baseUrl.replace(/\/$/, "");
  }

  public async lookupByPhone(
    phone: string,
    telemetry: ToolTelemetry,
    signal?: AbortSignal
  ): Promise<Record<string, unknown> | null> {
    const qs = new URLSearchParams({ phone });
    const res = await this.requestJson<Record<string, unknown>>(
      `/customer_lookup?${qs.toString()}`,
      { method: "GET" },
      telemetry,
      signal
    );
    return res.status === 404 ? null : res.data;
  }

  public async lookupByRegNumber(
    regNumber: string,
    telemetry: ToolTelemetry,
    signal?: AbortSignal
  ): Promise<Record<string, unknown> | null> {
    const qs = new URLSearchParams({ reg_number: regNumber.toUpperCase() });
    const res = await this.requestJson<Record<string, unknown>>(
      `/customer_lookup?${qs.toString()}`,
      { method: "GET" },
      telemetry,
      signal
    );
    return res.status === 404 ? null : res.data;
  }

  public async lookupByName(
    name: string,
    telemetry: ToolTelemetry,
    signal?: AbortSignal
  ): Promise<Array<Record<string, unknown>>> {
    const qs = new URLSearchParams({ name });
    const res = await this.requestJson<{ matches?: Array<Record<string, unknown>> }>(
      `/customer_lookup?${qs.toString()}`,
      { method: "GET" },
      telemetry,
      signal
    );
    if (res.status === 404 || !res.data) return [];
    return res.data.matches ?? [];
  }

  public async getSlotAvailability(
    date: string,
    window: SlotWindow | undefined,
    telemetry: ToolTelemetry,
    signal?: AbortSignal
  ): Promise<{ status: number; data: SlotInfo | SlotInfo[] | null }> {
    const qs = new URLSearchParams({ date });
    if (window) qs.set("window", window);

    return this.requestJson<SlotInfo | SlotInfo[]>(
      `/slot_availability?${qs.toString()}`,
      { method: "GET" },
      telemetry,
      signal
    );
  }

  /**
   * Creates exactly one ticket per thread using a deterministic Idempotency-Key.
   * Returns conflict=true on HTTP 409 (slot full) so the caller can downgrade
   * booking.status to awaiting_customer and re-create without slot_id if needed.
   */
  public async createTicket(
    payload: CreateTicketPayload,
    idempotencyKey: string,
    telemetry: ToolTelemetry,
    signal?: AbortSignal
  ): Promise<{
    conflict: boolean;
    ticket: CreateTicketResponse | null;
  }> {
    const res = await this.requestJson<CreateTicketResponse>(
      `/create_ticket`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify(payload),
      },
      telemetry,
      signal
    );

    if (res.status === 409) {
      return { conflict: true, ticket: null };
    }

    return { conflict: false, ticket: res.data };
  }

  private async requestJson<T>(
    path: string,
    init: RequestInit,
    telemetry: ToolTelemetry,
    masterSignal?: AbortSignal
  ): Promise<{ status: number; data: T | null }> {
    const url = `${this.baseUrl}${path}`;
    let lastError: unknown;

    for (let attempt = 1; attempt <= MAX_TOOL_ATTEMPTS; attempt++) {
      telemetry.calls += 1;

      const timeoutSignal = AbortSignal.timeout(PER_ATTEMPT_TIMEOUT_MS);
      const signal = masterSignal
        ? AbortSignal.any([masterSignal, timeoutSignal])
        : timeoutSignal;

      try {
        const response = await fetch(url, { ...init, signal });

        // Non-retryable business statuses
        if (response.status === 404 || response.status === 409) {
          return { status: response.status, data: null };
        }

        if (response.ok) {
          if (attempt > 1) telemetry.failuresRecovered += 1;
          const data = (await response.json()) as T;
          return { status: response.status, data };
        }

        const retryable =
          response.status === 503 ||
          response.status === 502 ||
          response.status === 504 ||
          response.status === 429;

        const text = await response.text().catch(() => "");
        if (!retryable || attempt === MAX_TOOL_ATTEMPTS) {
          throw new Error(`Mock tool ${path} failed with HTTP ${response.status}: ${text}`);
        }

        telemetry.retries += 1;
        await backoffWithJitter(attempt, masterSignal);
      } catch (err) {
        lastError = err;
        if (masterSignal?.aborted || attempt === MAX_TOOL_ATTEMPTS) {
          throw err;
        }
        telemetry.retries += 1;
        await backoffWithJitter(attempt, masterSignal);
      }
    }

    throw lastError ?? new Error(`Mock tool ${path} exhausted retries`);
  }
}

async function backoffWithJitter(attempt: number, signal?: AbortSignal): Promise<void> {
  const baseMs = Math.min(6_000, 400 * 2 ** (attempt - 1));
  const jitterMs = Math.floor(Math.random() * 250);
  await sleep(baseMs + jitterMs, signal);
}

export const mockToolsClient = new MockToolsClient();