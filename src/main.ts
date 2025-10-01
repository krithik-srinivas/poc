import { initLogger, getLogger } from './logger.js';
import { loadConfig } from './config.js';
import { RabbitMQIngress } from './ingress/rabbitmq.js';
import { SQSIngress } from './ingress/sqs.js';
import { IIngress } from './ingress/types.js';
import { validatePayload } from './validation/schema.js';
import { execute } from './execute.js';

async function bootstrap() {

  const cfg = loadConfig();
  initLogger(cfg.logLevel);
  const log = getLogger();
  log.info({ infraType: cfg.infraType, logLevel: cfg.logLevel }, 'Service starting');

  let ingress: IIngress;
  if (cfg.infraType === 'on-prem') {
    ingress = new RabbitMQIngress({ url: cfg.rabbitmqUrl!, queue: cfg.rabbitmqQueue!, prefetch: cfg.rabbitmqPrefetch! });
  } else {
    ingress = new SQSIngress({ region: cfg.awsRegion!, queueUrl: cfg.awsSqsQueueUrl! });
  }

  const handler = async (payload: any) => {
    const jobId = payload?.jobId ?? payload?.id ?? 'unknown';
    const jlog = getLogger({ jobId });

    const result = validatePayload(payload);
    if (!result.ok) {
      jlog.error({ result }, 'Skipping execution for invalid payload');
      return;
    }

    const modelName: string = payload?.model?.name ?? payload?.op?.name ?? 'unknown-model';
    const modelVersion: string | undefined = payload?.model?.version ?? payload?.op?.version;
    let inputPath: string | undefined = undefined;
    if (payload?.input?.provider === 'local_dir') {
      inputPath = payload?.input?.path;
    } else if (payload?.input?.provider === 'aws_s3') {
      inputPath = `s3://${payload?.input?.bucket}/${payload?.input?.key}`;
    }
    const outputDir: string | undefined = payload?.outputs?.find((o: any) => o.kind === 'result')?.path;

    await execute({ jobId, modelName, modelVersion, inputPath, outputDir });
  };

  const ack = async () => {
  };

  await ingress.start(handler, ack);

  process.on('SIGINT', async () => {
    log.info('SIGINT received, shutting down');
    await ingress.stop();
    process.exit(0);
  });
  process.on('SIGTERM', async () => {
    log.info('SIGTERM received, shutting down');
    await ingress.stop();
    process.exit(0);
  });
}

bootstrap().catch((err) => {
  const log = getLogger();
  log.error({ err: err?.stack || err }, 'Fatal error, exiting');
  process.exit(1);
});