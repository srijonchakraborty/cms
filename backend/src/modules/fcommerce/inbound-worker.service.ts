import { logger } from '../../utils/logger.js';
import type { FcOmnichannelService } from './fc-omnichannel.service.js';

/** Background worker loop for `fc_inbound_events` with event-triggered wakeups and graceful shutdown. */
export class FcInboundWorker {
  private timer: ReturnType<typeof setInterval> | null = null;
  private running = false;
  private stopped = false;

  constructor(
    private readonly service: FcOmnichannelService,
    private readonly pollIntervalMs = 30_000,
  ) {}

  start(): void {
    this.stopped = false;
    this.service.setOnEventsQueued(() => {
      void this.trigger();
    });
    if (!this.timer) {
      this.timer = setInterval(() => {
        void this.trigger();
      }, this.pollIntervalMs);
      this.timer.unref?.();
    }
  }

  stop(): void {
    this.stopped = true;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async trigger(): Promise<void> {
    if (this.stopped || this.running) {
      return;
    }
    this.running = true;
    try {
      let hasMore = true;
      while (!this.stopped && hasMore) {
        const { processed, failed } = await this.service.processPendingInboundEvents(10);
        hasMore = processed + failed >= 10;
      }
    } catch (err) {
      logger.error({ err }, 'F-Commerce inbound worker cycle failed');
    } finally {
      this.running = false;
    }
  }
}
