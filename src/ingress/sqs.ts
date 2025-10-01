import { SQSClient, ReceiveMessageCommand, DeleteMessageCommand } from '@aws-sdk/client-sqs';
import { getLogger } from '../logger.js';
import { AckFn, HandlerFn, IIngress } from './types.js';

export interface SQSIngressConfig {
  region: string;
  queueUrl: string;
}

export class SQSIngress implements IIngress {
  private client: SQSClient;
  private stopping = false;

  constructor(private cfg: SQSIngressConfig) {
    this.client = new SQSClient({ region: cfg.region });
  }

  async start(handler: HandlerFn, ack: AckFn): Promise<void> {
    const log = getLogger({ ingress: 'sqs' });
    log.debug({ queueUrl: this.cfg.queueUrl, region: this.cfg.region }, 'Starting SQS long-poll loop');

    // Long-poll loop
    const loop = async () => {
      while (!this.stopping) {
        try {
          const res = await this.client.send(new ReceiveMessageCommand({
            QueueUrl: this.cfg.queueUrl,
            MaxNumberOfMessages: 1,
            WaitTimeSeconds: 20,
            VisibilityTimeout: 30,
          }));

          if (!res.Messages || res.Messages.length === 0) {
            continue;
          }

          for (const m of res.Messages) {
            const body = m.Body ?? '';
            const receiptHandle = m.ReceiptHandle!;
            const rawLog = getLogger();
            rawLog.debug({ raw: body }, 'Message received');

            let parsed: any;
            try {
              parsed = JSON.parse(body);
            } catch (e) {
              rawLog.error({ err: e instanceof Error ? e.stack : e }, 'Invalid JSON, deleting to avoid redrive loop');
              await this.client.send(new DeleteMessageCommand({ QueueUrl: this.cfg.queueUrl, ReceiptHandle: receiptHandle }));
              continue;
            }

            const payloadJobId = parsed?.jobId ?? 'unknown';
            const logWithJob = getLogger({ jobId: payloadJobId });

            try {
              await Promise.resolve(handler(parsed));
              await Promise.resolve(ack());
              await this.client.send(new DeleteMessageCommand({ QueueUrl: this.cfg.queueUrl, ReceiptHandle: receiptHandle }));
              logWithJob.info('Message handled and deleted');
            } catch (e) {
              logWithJob.error({ err: e instanceof Error ? e.stack : e }, 'Handler failed; deleting in POC to avoid re-delivery');
              await this.client.send(new DeleteMessageCommand({ QueueUrl: this.cfg.queueUrl, ReceiptHandle: receiptHandle }));
            }
          }
        } catch (e) {
          log.error({ err: e instanceof Error ? e.stack : e }, 'SQS polling loop error');
        }
      }
    };

    void loop();
  }

  async stop(): Promise<void> {
    this.stopping = true;
    getLogger({ ingress: 'sqs' }).info('SQS ingress stopping');
  }
}