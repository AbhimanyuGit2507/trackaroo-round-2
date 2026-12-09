export class RateLimiter {
  private active = 0;
  private readonly queue: Array<() => void> = [];
  private readonly cooldownsByModel = new Map<string, number>();

  constructor(private readonly maxConcurrency: number) {}

  public setCooldown(model: string, ms: number): void {
    const jitter = Math.floor(Math.random() * 400);
    const target = Date.now() + ms + jitter;
    const current = this.cooldownsByModel.get(model) ?? 0;
    if (target > current) {
      this.cooldownsByModel.set(model, target);
    }
  }

  public getRemainingCooldownMs(model: string): number {
    const until = this.cooldownsByModel.get(model) ?? 0;
    return Math.max(0, until - Date.now());
  }

  public async run<T>(
    model: string,
    fn: () => Promise<T>,
    signal?: AbortSignal
  ): Promise<T> {
    await this.acquire(signal);
    try {
      await this.waitForCooldown(model, signal);
      return await fn();
    } finally {
      this.release();
    }
  }

  private async acquire(signal?: AbortSignal): Promise<void> {
    if (signal?.aborted) {
      throw signal.reason ?? new Error("Aborted while waiting for LLM slot");
    }

    if (this.active < this.maxConcurrency) {
      this.active += 1;
      return;
    }

    await new Promise<void>((resolve, reject) => {
      const onAbort = () => {
        const idx = this.queue.indexOf(onGrant);
        if (idx !== -1) this.queue.splice(idx, 1);
        reject(signal?.reason ?? new Error("Aborted while queued"));
      };

      const onGrant = () => {
        signal?.removeEventListener("abort", onAbort);
        resolve();
      };

      signal?.addEventListener("abort", onAbort, { once: true });
      this.queue.push(onGrant);
    });
  }

  private release(): void {
    const next = this.queue.shift();
    if (next) {
      next();
    } else {
      this.active = Math.max(0, this.active - 1);
    }
  }

  private async waitForCooldown(model: string, signal?: AbortSignal): Promise<void> {
    while (true) {
      const waitMs = this.getRemainingCooldownMs(model);
      if (waitMs <= 0) break;
      await sleep(waitMs, signal);
    }
  }
}

export function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason ?? new Error("Aborted during sleep"));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);

    const onAbort = () => {
      clearTimeout(timer);
      reject(signal?.reason ?? new Error("Aborted during sleep"));
    };

    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

export function parseRetryAfterMs(headerValue: string | null): number | null {
  if (!headerValue) return null;
  const seconds = Number(headerValue);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.ceil(seconds * 1000);
  }
  const dateMs = Date.parse(headerValue);
  if (!Number.isNaN(dateMs)) {
    return Math.max(0, dateMs - Date.now());
  }
  return null;
}