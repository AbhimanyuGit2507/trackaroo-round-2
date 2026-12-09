import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import { config } from "./config.js";
import { processThread } from "./pipeline/processThread.js";
import { ThreadSchema } from "./schemas/thread.js";

const app = express();

app.use(cors());
app.use(express.json({ limit: "2mb" }));

app.get("/health", (_req: Request, res: Response) => {
  res.json({
    status: "ok",
    provider: config.LLM_PROVIDER,
    model: config.LLM_MODEL,
    mockToolsUrl: config.MOCK_TOOLS_URL,
  });
});

/**
 * Grader contract: POST /process
 * Strictly returns ONLY fields permitted by schema/ticket.schema.json.
 */
app.post("/process", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = ThreadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: "Invalid thread payload",
        details: parsed.error.flatten(),
      });
      return;
    }

    const { ticket } = await processThread(parsed.data);
    res.status(200).json(ticket);
  } catch (err) {
    next(err);
  }
});

/**
 * Cockpit UI endpoint: returns the exact ticket PLUS evidence spans,
 * stage-by-stage trace, and mock-tool 503 retry telemetry.
 */
app.post("/process/inspect", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = ThreadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: "Invalid thread payload",
        details: parsed.error.flatten(),
      });
      return;
    }

    const result = await processThread(parsed.data);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error("[server] Unhandled error:", err);
  res.status(500).json({
    error: "Internal server error",
    message: err instanceof Error ? err.message : "Unknown error",
  });
});

app.listen(config.PORT, "0.0.0.0", () => {
  console.log(
    `[agent] Listening on http://0.0.0.0:${config.PORT} (provider=${config.LLM_PROVIDER}, model=${config.LLM_MODEL}, tools=${config.MOCK_TOOLS_URL})`
  );
});