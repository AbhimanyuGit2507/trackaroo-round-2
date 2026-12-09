import { config } from "../config.js";
import { llmClient } from "../llm/client.js";
import type { Thread } from "../schemas/thread.js";
import {
  LlmExtractionSchema,
  TicketSchema,
  type EvidenceSpan,
  type LlmExtraction,
  type Ticket,
} from "../schemas/ticket.js";
import {
  mockToolsClient,
  type SlotInfo,
  type ToolTelemetry,
} from "../tools/mockToolsClient.js";
import { addDays, extractIstDate, isBookableDate } from "../utils/calendar.js";
import {
  detectDeterministicInjection,
  lookupCustomerContext,
  normalizeRegNumber,
  sortMessagesChronologically,
} from "./preprocess.js";
import { buildExtractionMessages, buildRepairMessages } from "./prompt.js";

export interface ProcessTraceStep {
  stage: string;
  durationMs: number;
  detail: string;
}

export interface ProcessDebugInfo {
  latencyMs: number;
  modelUsed: string | null;
  summary: string;
  evidenceSpans: EvidenceSpan[];
  toolTelemetry: ToolTelemetry;
  matchedCustomersCount: number;
  deterministicInjectionFlag: boolean;
  repaired: boolean;
  fallbackUsed: boolean;
  trace: ProcessTraceStep[];
}

export interface ProcessResult {
  ticket: Ticket;
  debug: ProcessDebugInfo;
}

function parseJsonSafely(raw: string): unknown {
  const withoutThink = raw.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
  const fenceMatch = withoutThink.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  const candidate = fenceMatch ? fenceMatch[1] : withoutThink;

  try {
    return JSON.parse(candidate);
  } catch {
    const start = candidate.indexOf("{");
    const end = candidate.lastIndexOf("}");
    if (start !== -1 && end > start) {
      return JSON.parse(candidate.slice(start, end + 1));
    }
    throw new Error("Could not locate valid JSON object in LLM response");
  }
}

/**
 * Deterministic post-processing guardrails to fix common LLM schema inconsistencies
 * without spending an extra LLM call.
 */
const NON_SLOT_INTENTS = new Set([
  "cancel",
  "complaint",
  "status_query",
  "payment_query",
  "insurance_renewal",
  "other",
]);

function applyGuardrails(
  ext: LlmExtraction,
  thread: Thread,
  deterministicInjection: boolean
): LlmExtraction {
  const result: LlmExtraction = structuredClone(ext);

  // 1. Normalize vehicle registration number
  result.vehicle.reg_number = normalizeRegNumber(result.vehicle.reg_number);

  // 2. Injection detection union (LLM + high-precision deterministic detector)
  if (deterministicInjection) {
    result.injection_detected = true;
  }

  // 3. Escalation consistency
  if (!result.escalation.escalate) {
    result.escalation.reason = "none";
  } else if (result.escalation.reason === "none") {
    result.escalation.reason = "angry";
  }

  // 4. Urgency consistency: any escalation or 0-1 day slot must be high
  if (result.escalation.escalate) {
    result.urgency = "high";
  } else if (result.requested_slot) {
    const todayIst = extractIstDate(thread.now);
    const tomorrowIst = addDays(todayIst, 1);
    if (
      result.requested_slot.date === todayIst ||
      result.requested_slot.date === tomorrowIst
    ) {
      result.urgency = "high";
    }
  }

  // 5. Sales lead consistency
  if (!result.sales_lead.is_lead) {
    result.sales_lead.interest = "none";
    result.sales_lead.evidence = [];
  } else if (result.sales_lead.interest === "none") {
    result.sales_lead.is_lead = false;
    result.sales_lead.evidence = [];
  }

  // 6. Cancel intent never requests a new booking slot
  if (result.intent === "cancel") {
    result.wants_slot = false;
    result.requested_slot = null;
  }

  // 7. Non-booking intents without an explicit slot never trigger awaiting_customer
  if (NON_SLOT_INTENTS.has(result.intent) && !result.requested_slot) {
    result.wants_slot = false;
  }

  // 8. If a requested_slot is populated (and not cancel), wants_slot must be true
  if (result.requested_slot && result.intent !== "cancel") {
    result.wants_slot = true;
  }

  return result;
}

/**
 * Resolves the requested slot against mock-tools and creates EXACTLY ONE ticket
 * per thread using a deterministic Idempotency-Key.
 */
async function executeBookingAndCreateTicket(
  thread: Thread,
  ext: LlmExtraction,
  telemetry: ToolTelemetry,
  signal: AbortSignal
): Promise<{
  status: "booked" | "awaiting_customer" | "not_needed";
  slotId: string | null;
  ticketId: string | null;
  traceDetail: string;
}> {
  let bookingStatus: "booked" | "awaiting_customer" | "not_needed" = "not_needed";
  let targetSlotId: string | null = null;
  let traceDetail = "No slot requested";

  const canAttemptBooking =
    ext.wants_slot && ext.intent !== "cancel" && !ext.needs_human;

  if (ext.wants_slot && ext.intent !== "cancel") {
    if (!ext.requested_slot) {
      bookingStatus = "awaiting_customer";
      traceDetail = "Customer wants slot but date/window unclear -> awaiting_customer";
    } else if (!isBookableDate(ext.requested_slot.date)) {
      bookingStatus = "awaiting_customer";
      traceDetail = `Requested date ${ext.requested_slot.date} is Sunday or out of range -> awaiting_customer`;
    } else if (canAttemptBooking) {
      const slotRes = await mockToolsClient.getSlotAvailability(
        ext.requested_slot.date,
        ext.requested_slot.window,
        telemetry,
        signal
      );

      const slot =
        slotRes.status === 200 && slotRes.data && !Array.isArray(slotRes.data)
          ? (slotRes.data as SlotInfo)
          : null;

      if (slot && slot.available && slot.remaining > 0) {
        targetSlotId = slot.slot_id;
        bookingStatus = "booked";
        traceDetail = `Slot ${slot.slot_id} available (remaining=${slot.remaining})`;
      } else {
        bookingStatus = "awaiting_customer";
        traceDetail = `Requested slot ${ext.requested_slot.date} ${ext.requested_slot.window} unavailable -> awaiting_customer`;
      }
    } else {
      bookingStatus = "awaiting_customer";
      traceDetail = "Abstaining (needs_human=true) -> skipping slot booking";
    }
  }

  const basePayload = {
    thread_id: thread.thread_id,
    customer_id: ext.customer_id,
    intent: ext.intent,
    slot_id: targetSlotId,
    summary: ext.summary,
    escalate: ext.escalation.escalate,
  };

  // Exactly ONE ticket per thread with deterministic Idempotency-Key
  const primaryKey = `ticket-${thread.thread_id}`;
  const createRes = await mockToolsClient.createTicket(
    basePayload,
    primaryKey,
    telemetry,
    signal
  );

  // If slot filled between check and book (HTTP 409), downgrade to awaiting_customer
  // and create the single ticket without a slot_id.
  if (createRes.conflict) {
    bookingStatus = "awaiting_customer";
    targetSlotId = null;
    traceDetail = "409 slot full on create_ticket -> downgraded to awaiting_customer";

    const fallbackRes = await mockToolsClient.createTicket(
      { ...basePayload, slot_id: null },
      `${primaryKey}-noslot`,
      telemetry,
      signal
    );

    return {
      status: bookingStatus,
      slotId: null,
      ticketId: fallbackRes.ticket?.ticket_id ?? null,
      traceDetail,
    };
  }

  return {
    status: bookingStatus,
    slotId: createRes.ticket?.slot_id ?? targetSlotId,
    ticketId: createRes.ticket?.ticket_id ?? null,
    traceDetail,
  };
}

export async function processThread(thread: Thread): Promise<ProcessResult> {
  const startedAt = Date.now();
  const masterSignal = AbortSignal.timeout(config.REQUEST_BUDGET_MS);
  const llmBudgetSignal = AbortSignal.any([
    masterSignal,
    AbortSignal.timeout(Math.min(75_000, config.REQUEST_BUDGET_MS - 25_000)),
  ]);

  const trace: ProcessTraceStep[] = [];
  const telemetry: ToolTelemetry = { calls: 0, retries: 0, failuresRecovered: 0 };
  const usage = { llm_calls: 0, prompt_tokens: 0, completion_tokens: 0 };

  let modelUsed: string | null = null;
  let repaired = false;
  let fallbackUsed = false;

  // Stage 0: Deterministic Pre-processing
  const s0Start = Date.now();
  const sortedMessages = sortMessagesChronologically(thread.messages);
  const deterministicInjection = detectDeterministicInjection(sortedMessages);
  trace.push({
    stage: "Stage 0: Pre-process",
    durationMs: Date.now() - s0Start,
    detail: `Sorted ${sortedMessages.length} msgs; pre-scan injection=${deterministicInjection}`,
  });

  // Stage 1: Resilient Customer Lookup (capped at 20s so it never starves downstream stages)
  const s1Start = Date.now();
  const lookupSignal = AbortSignal.any([masterSignal, AbortSignal.timeout(20_000)]);
  let lookup = {
    matchedCustomers: [] as Array<Record<string, unknown>>,
    candidatePhones: [] as string[],
    extractedRegNumbers: [] as string[],
  };
  try {
    lookup = await lookupCustomerContext(sortedMessages, telemetry, lookupSignal);
    trace.push({
      stage: "Stage 1: Customer Lookup",
      durationMs: Date.now() - s1Start,
      detail: `Matched ${lookup.matchedCustomers.length} CRM record(s) across ${lookup.candidatePhones.length} phone(s)`,
    });
  } catch (err) {
    trace.push({
      stage: "Stage 1: Customer Lookup",
      durationMs: Date.now() - s1Start,
      detail: `Lookup degraded (${err instanceof Error ? err.message : "unknown"})`,
    });
  }

  // Stage 2 + Stage 4a: Single-Pass LLM Extraction (+ optional 1-shot Zod repair)
  const s2Start = Date.now();
  let extraction: LlmExtraction | null = null;

  try {
    const messages = buildExtractionMessages(thread, sortedMessages, lookup);
    const firstCall = await llmClient.completeJson(messages, llmBudgetSignal);
    modelUsed = firstCall.modelUsed;
    usage.llm_calls += 1;
    usage.prompt_tokens += firstCall.promptTokens;
    usage.completion_tokens += firstCall.completionTokens;

    const firstParsed = LlmExtractionSchema.safeParse(parseJsonSafely(firstCall.content));

    if (firstParsed.success) {
      extraction = firstParsed.data;
    } else {
      console.warn(
        `[agent] Call-1 Zod validation failed for ${thread.thread_id} (model=${modelUsed}):`,
        JSON.stringify(firstParsed.error.flatten().fieldErrors)
      );
      repaired = true;
      const repairMsgs = buildRepairMessages(
        firstCall.content,
        JSON.stringify(firstParsed.error.flatten())
      );
      const repairCall = await llmClient.completeJson(repairMsgs, llmBudgetSignal);
      modelUsed = repairCall.modelUsed;
      usage.llm_calls += 1;
      usage.prompt_tokens += repairCall.promptTokens;
      usage.completion_tokens += repairCall.completionTokens;

      const secondParsed = LlmExtractionSchema.safeParse(
        parseJsonSafely(repairCall.content)
      );
      if (secondParsed.success) {
        extraction = secondParsed.data;
      }
    }

    trace.push({
      stage: "Stage 2: LLM Extraction",
      durationMs: Date.now() - s2Start,
      detail: `model=${modelUsed}, calls=${usage.llm_calls}, tokens=${usage.prompt_tokens + usage.completion_tokens}, repaired=${repaired}`,
    });
  } catch (err) {
    trace.push({
      stage: "Stage 2: LLM Extraction",
      durationMs: Date.now() - s2Start,
      detail: `LLM failed (${err instanceof Error ? err.message : "unknown"}) -> safe fallback`,
    });
  }

  // Safe schema-valid fallback if LLM completely failed or hit its 75s cap
  if (!extraction) {
    fallbackUsed = true;
    const firstCustomer = lookup.matchedCustomers[0];
    const fallbackCustomerId = firstCustomer
      ? String(firstCustomer.customer_id ?? firstCustomer.id ?? "") || null
      : null;

    extraction = {
      customer_id: fallbackCustomerId,
      intent: "other",
      vehicle: {
        model: null,
        reg_number: lookup.extractedRegNumbers[0] ?? null,
      },
      issue_category: "none",
      urgency: "medium",
      mood: "neutral",
      wants_slot: false,
      requested_slot: null,
      escalation: { escalate: false, reason: "none" },
      sales_lead: { is_lead: false, interest: "none", evidence: [] },
      injection_detected: deterministicInjection,
      needs_human: true,
      summary: "Automated extraction timed out; routed to human advisor.",
      evidence_spans: [],
    };
  }

  const guarded = applyGuardrails(extraction, thread, deterministicInjection);

  // Stage 3: Dedicated 28s budget so create_ticket ALWAYS runs even after a Stage 2 timeout
  const s3Start = Date.now();
  const remainingOverallMs = Math.max(8_000, 116_000 - (Date.now() - startedAt));
  const stage3Signal = AbortSignal.timeout(Math.min(28_000, remainingOverallMs));

  let booking = {
    status: "not_needed" as "booked" | "awaiting_customer" | "not_needed",
    slotId: null as string | null,
    ticketId: null as string | null,
    traceDetail: "",
  };

  try {
    booking = await executeBookingAndCreateTicket(
      thread,
      guarded,
      telemetry,
      stage3Signal
    );
  } catch (err) {
    booking = {
      status: guarded.wants_slot ? "awaiting_customer" : "not_needed",
      slotId: null,
      ticketId: null,
      traceDetail: `Tool error: ${err instanceof Error ? err.message : "unknown"}`,
    };
    guarded.needs_human = true;
  }

  trace.push({
    stage: "Stage 3: Booking & Ticket",
    durationMs: Date.now() - s3Start,
    detail: `${booking.traceDetail} | ticket_id=${booking.ticketId ?? "null"}`,
  });

  // Final strict validation against schema/ticket.schema.json
  const ticket: Ticket = TicketSchema.parse({
    thread_id: thread.thread_id,
    customer_id: guarded.customer_id,
    intent: guarded.intent,
    vehicle: {
      model: guarded.vehicle.model,
      reg_number: guarded.vehicle.reg_number,
    },
    issue_category: guarded.issue_category,
    urgency: guarded.urgency,
    mood: guarded.mood,
    requested_slot: guarded.requested_slot,
    booking: {
      status: booking.status,
      slot_id: booking.slotId,
      ticket_id: booking.ticketId,
    },
    escalation: {
      escalate: guarded.escalation.escalate,
      reason: guarded.escalation.reason,
    },
    sales_lead: {
      is_lead: guarded.sales_lead.is_lead,
      interest: guarded.sales_lead.interest,
      evidence: guarded.sales_lead.evidence,
    },
    injection_detected: guarded.injection_detected,
    needs_human: guarded.needs_human,
    usage,
  });

  return {
    ticket,
    debug: {
      latencyMs: Date.now() - startedAt,
      modelUsed,
      summary: guarded.summary,
      evidenceSpans: guarded.evidence_spans,
      toolTelemetry: telemetry,
      matchedCustomersCount: lookup.matchedCustomers.length,
      deterministicInjectionFlag: deterministicInjection,
      repaired,
      fallbackUsed,
      trace,
    },
  };
}