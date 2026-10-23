import { LlmCallQueue, QueueTimeoutError } from './llm-call-queue.service';
import type { MistralConfigService } from './mistral.config';

function makeConfig(concurrency: number): MistralConfigService {
  return { concurrency } as unknown as MistralConfigService;
}

describe('LlmCallQueue', () => {
  it('rend un slot immédiatement si la capacité est disponible', async () => {
    const queue = new LlmCallQueue(makeConfig(1));
    const slot = await queue.acquire(1000);
    expect(typeof slot.release).toBe('function');
    slot.release();
  });

  it('sérialise les acquisitions quand N=1 (FIFO)', async () => {
    const queue = new LlmCallQueue(makeConfig(1));
    const order: number[] = [];

    const first = queue.acquire(5000).then(async (slot) => {
      order.push(1);
      await new Promise((r) => setTimeout(r, 20));
      slot.release();
    });
    const second = queue.acquire(5000).then((slot) => {
      order.push(2);
      slot.release();
    });
    const third = queue.acquire(5000).then((slot) => {
      order.push(3);
      slot.release();
    });

    await Promise.all([first, second, third]);
    expect(order).toEqual([1, 2, 3]);
  });

  it('autorise N=3 acquisitions parallèles', async () => {
    const queue = new LlmCallQueue(makeConfig(3));
    const s1 = await queue.acquire(100);
    const s2 = await queue.acquire(100);
    const s3 = await queue.acquire(100);
    expect(s1).toBeDefined();
    expect(s2).toBeDefined();
    expect(s3).toBeDefined();
    s1.release();
    s2.release();
    s3.release();
  });

  it('lève QueueTimeoutError si l’attente excède le timeout', async () => {
    const queue = new LlmCallQueue(makeConfig(1));
    const held = await queue.acquire(1000);
    try {
      await expect(queue.acquire(30)).rejects.toBeInstanceOf(QueueTimeoutError);
    } finally {
      held.release();
    }
  });

  it('release ne consomme pas plus que la capacité (double release ignoré)', async () => {
    const queue = new LlmCallQueue(makeConfig(2));
    const s1 = await queue.acquire(100);
    const s2 = await queue.acquire(100);
    s1.release();
    s1.release();
    s2.release();
    // capacité restaurée à 2 — une nouvelle acquisition est immédiate
    const s3 = await queue.acquire(100);
    const s4 = await queue.acquire(100);
    expect(s3).toBeDefined();
    expect(s4).toBeDefined();
    s3.release();
    s4.release();
  });
});
