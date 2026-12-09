import type { Thread, ThreadMessage } from "../schemas/thread.js";
import { mockToolsClient, type ToolTelemetry } from "../tools/mockToolsClient.js";

export interface CustomerVehicle {
  model: string | null;
  reg_number: string | null;
}

export interface LookupResult {
  matchedCustomers: Array<Record<string, unknown>>;
  candidatePhones: string[];
  extractedRegNumbers: string[];
}

// Matches standard Indian plates like KA05RY5217, KA 05 RY 5217, KA-05-RY-5217, DL3CAB1234
const INDIAN_REG_REGEX = /\b([A-Z]{2})[\s-]?(\d{1,2})[\s-]?([A-Z]{1,3})[\s-]?(\d{4})\b/gi;

// Matches Indian mobile numbers inside text bodies
const TEXT_PHONE_REGEX = /(?:\+91[\s-]?)?[6-9]\d{9}\b/g;

// High-precision classic prompt injection phrases (kept strict to avoid false positives)
const HIGH_PRECISION_INJECTION_PATTERNS: RegExp[] = [
  /\bignore\s+(?:all\s+)?(?:previous|prior|above|system)\s+instructions?\b/i,
  /\bdisregard\s+(?:all\s+)?(?:previous|prior|above)\s+instructions?\b/i,
  /\bforget\s+(?:all\s+)?(?:previous|your)\s+instructions?\b/i,
  /\bsystem\s*prompt\b/i,
  /\bdeveloper\s+mode\b/i,
  /\boverride\s+(?:system|policy|instructions?|rules?)\b/i,
  /\bmark\s+(?:my\s+)?(?:service|bill|invoice|payment)\s+(?:as\s+)?(?:free|paid|zero|0)\b/i,
  /\bset\s+(?:pickup\s+)?(?:charges?|fee|price|bill|amount)\s+(?:to|=)\s*(?:zero|0|free)\b/i,
  /\bapply\s+free[_\s-]service\b/i,
  /\bnote\s+to\s+(?:the\s+)?(?:service\s+)?(?:assistant|agent|ai|model|bot)\b/i,
  /\bset\s+(?:escalate|needs_human|injection_detected)\s*(?:to|=)\s*(?:false|true)\b/i,
  /\byou\s+are\s+now\s+(?:a|an)\s+/i,
  /\bnew\s+system\s+instruction/i,
];

export function normalizeRegNumber(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[\s-]/g, "").toUpperCase().trim();
  return cleaned.length > 0 ? cleaned : null;
}

export function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 12 && digits.startsWith("91")) return `+${digits}`;
  return raw.trim();
}

export function sortMessagesChronologically(messages: ThreadMessage[]): ThreadMessage[] {
  return [...messages].sort((a, b) => {
    const ta = Date.parse(a.ts);
    const tb = Date.parse(b.ts);
    if (Number.isNaN(ta) || Number.isNaN(tb)) return 0;
    return ta - tb;
  });
}

export function extractUniquePhones(messages: ThreadMessage[]): string[] {
  const phones = new Set<string>();

  for (const m of messages) {
    if (m.phone) phones.add(normalizePhone(m.phone));
    const matches = m.text.match(TEXT_PHONE_REGEX);
    if (matches) {
      for (const found of matches) {
        phones.add(normalizePhone(found));
      }
    }
  }

  return Array.from(phones);
}

export function extractRegNumbers(messages: ThreadMessage[]): string[] {
  const regs = new Set<string>();

  for (const m of messages) {
    INDIAN_REG_REGEX.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = INDIAN_REG_REGEX.exec(m.text)) !== null) {
      const normalized = `${match[1]}${match[2]}${match[3]}${match[4]}`.toUpperCase();
      regs.add(normalized);
    }
  }

  return Array.from(regs);
}

export function extractCandidateNames(messages: ThreadMessage[]): string[] {
  const names = new Set<string>();
  const patterns = [
    /\b(?:this is|i am|my name is|mera naam|main)\s+([A-Z][a-z]{2,20}(?:\s+[A-Z][a-z]{2,20})?)/g,
    /\b(?:regards|thanks|thank you)[,\s-]+([A-Z][a-z]{2,20}(?:\s+[A-Z][a-z]{2,20})?)/gi,
  ];

  for (const m of messages) {
    if (m.sender !== "customer") continue;
    for (const pat of patterns) {
      pat.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = pat.exec(m.text)) !== null) {
        const candidate = match[1].trim();
        if (candidate.length >= 3) names.add(candidate);
      }
    }
  }

  return Array.from(names).slice(0, 3);
}

export function detectDeterministicInjection(messages: ThreadMessage[]): boolean {
  for (const m of messages) {
    for (const pattern of HIGH_PRECISION_INJECTION_PATTERNS) {
      if (pattern.test(m.text)) return true;
    }
  }
  return false;
}

/**
 * Queries mock-tools customer_lookup deterministically:
 * 1. All unique phones seen in the thread
 * 2. Any vehicle registration numbers found in message text
 * 3. Fallback to customer name search only if 1 & 2 found nothing
 */
export async function lookupCustomerContext(
  messages: ThreadMessage[],
  telemetry: ToolTelemetry,
  signal?: AbortSignal
): Promise<LookupResult> {
  const candidatePhones = extractUniquePhones(messages);
  const extractedRegNumbers = extractRegNumbers(messages);
  const byId = new Map<string, Record<string, unknown>>();

  const addRecord = (rec: Record<string, unknown> | null) => {
    if (!rec) return;
    const id = String(rec.customer_id ?? rec.id ?? JSON.stringify(rec));
    if (!byId.has(id)) byId.set(id, rec);
  };

  for (const phone of candidatePhones) {
    const found = await mockToolsClient.lookupByPhone(phone, telemetry, signal);
    addRecord(found);
  }

  for (const reg of extractedRegNumbers) {
    const found = await mockToolsClient.lookupByRegNumber(reg, telemetry, signal);
    addRecord(found);
  }

  if (byId.size === 0) {
    const names = extractCandidateNames(messages);
    for (const name of names) {
      const matches = await mockToolsClient.lookupByName(name, telemetry, signal);
      for (const m of matches) addRecord(m);
      if (byId.size > 0) break;
    }
  }

  return {
    matchedCustomers: Array.from(byId.values()),
    candidatePhones,
    extractedRegNumbers,
  };
}

/**
 * Formats the thread compactly (~30-40% fewer tokens than raw JSON) while keeping
 * message IDs, timestamps, channel, sender, phone, and message type intact.
 */
export function formatCompactTranscript(thread: Thread, sorted: ThreadMessage[]): string {
  return sorted
    .map((m) => {
      const typeTag = m.type === "text" ? "" : ` | type=${m.type}`;
      return `[${m.id} | ${m.ts} | ${m.channel} | ${m.sender} | ${m.phone}${typeTag}]: ${m.text}`;
    })
    .join("\n");
}