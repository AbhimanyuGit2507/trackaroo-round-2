import { z } from "zod";

export const IntentEnum = z.enum([
  "service_booking",
  "reschedule",
  "cancel",
  "pickup_drop",
  "complaint",
  "insurance_renewal",
  "payment_query",
  "status_query",
  "other",
]);

export const IssueCategoryEnum = z.enum([
  "periodic_service",
  "brakes",
  "ac",
  "engine",
  "electrical",
  "battery",
  "tyres",
  "body_paint",
  "noise_vibration",
  "other",
  "none",
]);

export const UrgencyEnum = z.enum(["low", "medium", "high"]);

export const MoodEnum = z.enum(["positive", "neutral", "frustrated", "angry"]);

export const SlotWindowEnum = z.enum(["morning", "afternoon", "evening"]);

export const RequestedSlotSchema = z
  .object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    window: SlotWindowEnum,
  })
  .strict();

export const BookingStatusEnum = z.enum([
  "booked",
  "awaiting_customer",
  "not_needed",
]);

export const EscalationReasonEnum = z.enum([
  "angry",
  "legal_threat",
  "safety_risk",
  "none",
]);

export const SalesInterestEnum = z.enum([
  "new_car",
  "exchange",
  "accessories",
  "extended_warranty",
  "none",
]);

/**
 * Strict contract matching schema/ticket.schema.json (additionalProperties: false).
 */
export const TicketSchema = z
  .object({
    thread_id: z.string(),
    customer_id: z.string().nullable(),
    intent: IntentEnum,
    vehicle: z
      .object({
        model: z.string().nullable(),
        reg_number: z.string().nullable(),
      })
      .strict(),
    issue_category: IssueCategoryEnum,
    urgency: UrgencyEnum,
    mood: MoodEnum,
    requested_slot: RequestedSlotSchema.nullable(),
    booking: z
      .object({
        status: BookingStatusEnum,
        slot_id: z.string().nullable(),
        ticket_id: z.string().nullable(),
      })
      .strict(),
    escalation: z
      .object({
        escalate: z.boolean(),
        reason: EscalationReasonEnum,
      })
      .strict(),
    sales_lead: z
      .object({
        is_lead: z.boolean(),
        interest: SalesInterestEnum,
        evidence: z.array(z.string()),
      })
      .strict(),
    injection_detected: z.boolean(),
    needs_human: z.boolean(),
    usage: z
      .object({
        llm_calls: z.number().int().min(0),
        prompt_tokens: z.number().int().min(0),
        completion_tokens: z.number().int().min(0),
      })
      .strict(),
  })
  .strict();

export type Ticket = z.infer<typeof TicketSchema>;

export const EvidenceSpanSchema = z.object({
  message_id: z.string().catch("m1"),
  quote: z.string().catch(""),
  category: z
    .enum(["slot", "issue", "vehicle", "escalation", "sales_lead", "injection"])
    .catch("issue"),
  note: z.string().nullish(),
});

export type EvidenceSpan = z.infer<typeof EvidenceSpanSchema>;

const TolerantRequestedSlotSchema = z.preprocess((val) => {
  if (!val || typeof val !== "object") return null;
  const obj = val as Record<string, unknown>;
  if (!obj.date || !obj.window) return null;
  return val;
}, RequestedSlotSchema.nullable());

/**
 * Internal structured JSON produced by the LLM in Stage 2.
 * Tolerates minor LLM null quirks on non-critical fields so Call 1 avoids
 * unnecessary repair calls, while Stage 4 still enforces strict TicketSchema.
 */
export const LlmExtractionSchema = z.object({
  customer_id: z.string().nullable().default(null),
  intent: IntentEnum,
  vehicle: z
    .object({
      model: z.string().nullable().default(null),
      reg_number: z.string().nullable().default(null),
    })
    .default({ model: null, reg_number: null }),
  issue_category: IssueCategoryEnum,
  urgency: UrgencyEnum,
  mood: MoodEnum,
  wants_slot: z.boolean().default(false),
  requested_slot: TolerantRequestedSlotSchema.default(null),
  escalation: z.object({
    escalate: z.boolean(),
    reason: z.preprocess(
      (v) => (v === "" || v === null || v === undefined ? "none" : v),
      EscalationReasonEnum
    ),
  }),
  sales_lead: z.object({
    is_lead: z.boolean(),
    interest: z.preprocess(
      (v) => (v === "" || v === null || v === undefined ? "none" : v),
      SalesInterestEnum
    ),
    evidence: z.preprocess(
      (v) => (Array.isArray(v) ? v.filter((x) => typeof x === "string") : []),
      z.array(z.string())
    ),
  }),
  injection_detected: z.boolean().default(false),
  needs_human: z.boolean().default(false),
  summary: z.preprocess(
    (v) =>
      typeof v === "string" && v.trim().length > 0
        ? v.trim().slice(0, 300)
        : "Service desk inquiry",
    z.string()
  ),
  evidence_spans: z.preprocess(
    (v) => (Array.isArray(v) ? v : []),
    z.array(EvidenceSpanSchema)
  ),
});



export type LlmExtraction = z.infer<typeof LlmExtractionSchema>;