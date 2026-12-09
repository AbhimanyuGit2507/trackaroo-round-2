import { z } from "zod";

export const MessageSchema = z
  .object({
    id: z.string(),
    channel: z.enum(["whatsapp", "sms"]),
    sender: z.enum(["customer", "dealer"]),
    phone: z.string(),
    ts: z.string(),
    type: z.enum(["text", "voice_note_transcript", "forwarded"]),
    text: z.string(),
  })
  .strict();

export const ThreadSchema = z
  .object({
    thread_id: z.string().min(1),
    dealership: z.string(),
    now: z.string(),
    messages: z.array(MessageSchema).min(1),
  })
  .strict();

export type ThreadMessage = z.infer<typeof MessageSchema>;
export type Thread = z.infer<typeof ThreadSchema>;