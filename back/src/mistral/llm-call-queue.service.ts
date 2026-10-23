import { Injectable } from '@nestjs/common';
import { MistralConfigService } from './mistral.config';

export class QueueTimeoutError extends Error {
  constructor(timeoutMs: number) {
    super(`Délai d'attente dans la file LLM dépassé (${timeoutMs} ms)`);
    this.name = 'QueueTimeoutError';
  }
}

export type QueueSlot = { release: () => void };

type Waiter = {
  resolve: (slot: QueueSlot) => void;
  reject: (err: Error) => void;
  timer: NodeJS.Timeout;
};

/**
 * Sémaphore FIFO pour borner le nombre d'appels LLM concurrents.
 * Acquisition bloquante avec timeout : si la file met plus de `timeoutMs`
 * à libérer un slot, l'appelant reçoit une `QueueTimeoutError`.
 */
@Injectable()
export class LlmCallQueue {
  private readonly capacity: number;
  private available: number;
  private readonly waiters: Waiter[] = [];

  constructor(config: MistralConfigService) {
    this.capacity = config.concurrency;
    this.available = config.concurrency;
  }

  async acquire(timeoutMs: number): Promise<QueueSlot> {
    if (this.available > 0) {
      this.available -= 1;
      return this.makeSlot();
    }

    return new Promise<QueueSlot>((resolve, reject) => {
      const timer = setTimeout(() => {
        const idx = this.waiters.findIndex((w) => w.timer === timer);
        if (idx !== -1) {
          this.waiters.splice(idx, 1);
        }
        reject(new QueueTimeoutError(timeoutMs));
      }, timeoutMs);
      this.waiters.push({ resolve, reject, timer });
    });
  }

  private makeSlot(): QueueSlot {
    let released = false;
    return {
      release: () => {
        if (released) return;
        released = true;
        const next = this.waiters.shift();
        if (next) {
          clearTimeout(next.timer);
          next.resolve(this.makeSlot());
          return;
        }
        if (this.available < this.capacity) {
          this.available += 1;
        }
      },
    };
  }
}
