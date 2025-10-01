import dotenv from 'dotenv';
import { getLogger } from './logger.js';

dotenv.config();

export type InfraType = 'on-prem' | 'cloud';

export interface AppConfig {
  infraType: InfraType;
  logLevel: 'debug' | 'info' | 'warn' | 'error';

  // RabbitMQ
  rabbitmqUrl?: string;
  rabbitmqQueue?: string;
  rabbitmqPrefetch?: number;

  // AWS SQS
  awsRegion?: string;
  awsSqsQueueUrl?: string;
}

function requireEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing required environment variable: ${name}`);
  return v;
}

export function loadConfig(): AppConfig {
  const logLevel = (process.env.LOG_LEVEL as AppConfig['logLevel']) || 'info';
  const infraType = process.env.INFRA_TYPE as InfraType;

  const logger = getLogger();
  logger.debug({ infraType, logLevel }, 'Loaded environment variables');

  if (infraType !== 'on-prem' && infraType !== 'cloud') {
    logger.error({ infraType }, 'Invalid INFRA_TYPE. Expected on-prem | cloud');
    process.exit(1);
  }

  if (infraType === 'on-prem') {
    try {
      const rabbitmqUrl = requireEnv('RABBITMQ_URL');
      const rabbitmqQueue = requireEnv('RABBITMQ_QUEUE');
      const prefetchStr = process.env.RABBITMQ_PREFETCH || '1';
      const rabbitmqPrefetch = Number(prefetchStr);
      if (!Number.isFinite(rabbitmqPrefetch) || rabbitmqPrefetch <= 0) {
        throw new Error('RABBITMQ_PREFETCH must be a positive integer');
      }
      return { infraType, logLevel, rabbitmqUrl, rabbitmqQueue, rabbitmqPrefetch };
    } catch (e) {
      logger.error({ err: e instanceof Error ? e.stack : e }, 'Environment validation failed for on-prem');
      process.exit(1);
    }
  } else {
    try {
      const awsRegion = requireEnv('AWS_REGION');
      const awsSqsQueueUrl = requireEnv('AWS_SQS_QUEUE_URL');
      return { infraType, logLevel, awsRegion, awsSqsQueueUrl };
    } catch (e) {
      logger.error({ err: e instanceof Error ? e.stack : e }, 'Environment validation failed for cloud');
      process.exit(1);
    }
  }
}