import amqplib from 'amqplib';
import { getLogger } from '../logger.js';
import { AckFn, HandlerFn, IIngress } from './types.js';

export interface RabbitIngressConfig {
  url: string;
  queue: string;
  prefetch: number;
}

export class RabbitMQIngress implements IIngress {
  private conn: any = null;
  private channel: any = null;
  private stopping = false;

  constructor(private cfg: RabbitIngressConfig) {}

  async start(handler: HandlerFn, ack: AckFn): Promise<void> {
    const log = getLogger({ ingress: 'rabbitmq' });
    log.debug({ url: this.cfg.url, queue: this.cfg.queue, prefetch: this.cfg.prefetch }, 'Connecting to RabbitMQ');

    this.conn = await amqplib.connect(this.cfg.url);
    this.channel = await this.conn.createChannel();
    await this.channel.prefetch(this.cfg.prefetch);
    await this.channel.assertQueue(this.cfg.queue, { durable: true });

    log.info({ queue: this.cfg.queue }, 'RabbitMQ ingress started');

    const onMessage = async (msg: any) => {
      if (!msg) return; // consumer cancelled
      const content = msg.content.toString('utf8');
      const jobLog = getLogger();
      jobLog.debug({ raw: content }, 'Message received');

      let parsed: any;
      try {
        parsed = JSON.parse(content);
      } catch (e) {
        jobLog.error({ err: e instanceof Error ? e.stack : e }, 'Invalid JSON, skipping and acking');
        this.channel!.ack(msg);
        return;
      }

      const payloadJobId = parsed?.jobId ?? 'unknown';
      const logWithJob = getLogger({ jobId: payloadJobId });
      try {
        await Promise.resolve(handler(parsed));
        await Promise.resolve(ack());
        this.channel!.ack(msg);
        logWithJob.info({ queue: this.cfg.queue }, 'Message handled and acked');
      } catch (e) {
        logWithJob.error({ err: e instanceof Error ? e.stack : e }, 'Handler failed; acking to avoid re-delivery in POC');
        this.channel!.ack(msg);
      }
    };

    await this.channel.consume(this.cfg.queue, onMessage, { noAck: false });

    this.conn.on('close', () => {
      if (!this.stopping) {
        log.error('RabbitMQ connection closed unexpectedly');
      } else {
        log.info('RabbitMQ connection closed');
      }
    });

    this.conn.on('error', (err: unknown) => {
      log.error({ err }, 'RabbitMQ connection error');
    });
  }

  async stop(): Promise<void> {
    this.stopping = true;
    const log = getLogger({ ingress: 'rabbitmq' });
    try {
      await this.channel?.close();
      await this.conn?.close();
      log.info('RabbitMQ ingress stopped');
    } catch (e) {
      log.error({ err: e instanceof Error ? e.stack : e }, 'Error while stopping RabbitMQ ingress');
    }
  }
}