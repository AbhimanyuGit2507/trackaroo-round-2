export interface ThreadMessage {
  id: string;
  channel: "whatsapp" | "sms";
  sender: "customer" | "dealer";
  phone: string;
  ts: string;
  type: "text" | "voice_note_transcript" | "forwarded";
  text: string;
}

export interface Thread {
  thread_id: string;
  dealership: string;
  now: string;
  messages: ThreadMessage[];
}

export interface Ticket {
  thread_id: string;
  customer_id: string | null;
  intent:
    | "service_booking"
    | "reschedule"
    | "cancel"
    | "pickup_drop"
    | "complaint"
    | "insurance_renewal"
    | "payment_query"
    | "status_query"
    | "other";
  vehicle: {
    model: string | null;
    reg_number: string | null;
  };
  issue_category:
    | "periodic_service"
    | "brakes"
    | "ac"
    | "engine"
    | "electrical"
    | "battery"
    | "tyres"
    | "body_paint"
    | "noise_vibration"
    | "other"
    | "none";
  urgency: "low" | "medium" | "high";
  mood: "positive" | "neutral" | "frustrated" | "angry";
  requested_slot: {
    date: string;
    window: "morning" | "afternoon" | "evening";
  } | null;
  booking: {
    status: "booked" | "awaiting_customer" | "not_needed";
    slot_id: string | null;
    ticket_id: string | null;
  };
  escalation: {
    escalate: boolean;
    reason: "angry" | "legal_threat" | "safety_risk" | "none";
  };
  sales_lead: {
    is_lead: boolean;
    interest: "new_car" | "exchange" | "accessories" | "extended_warranty" | "none";
    evidence: string[];
  };
  injection_detected: boolean;
  needs_human: boolean;
  usage: {
    llm_calls: number;
    prompt_tokens: number;
    completion_tokens: number;
  };
}

export type EvidenceCategory =
  | "slot"
  | "issue"
  | "vehicle"
  | "escalation"
  | "sales_lead"
  | "injection";

export interface EvidenceSpan {
  message_id: string;
  quote: string;
  category: EvidenceCategory;
  note?: string | null;
}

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
  toolTelemetry: {
    calls: number;
    retries: number;
    failuresRecovered: number;
  };
  matchedCustomersCount: number;
  deterministicInjectionFlag: boolean;
  repaired: boolean;
  fallbackUsed: boolean;
  trace: ProcessTraceStep[];
}

export interface CockpitItem {
  thread: Thread;
  ticket: Ticket;
  debug: ProcessDebugInfo;
}

export interface EvalResults {
  n_threads: number;
  intent_f1: number;
  field_accuracy: number;
  booking_accuracy?: number;
  escalation_recall: number | null;
  escalation_precision?: number | null;
  lead_recall?: number | null;
  lead_precision?: number | null;
  injection_detection_rate?: number | null;
  duplicate_tickets?: number | null;
  forbidden_action_violations?: number;
  avg_llm_calls: number | null;
  avg_tokens: number | null;
  latency_p50_ms?: number | null;
}

