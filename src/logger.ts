import pino, { Logger as PinoLogger } from 'pino';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

let baseLogger: PinoLogger | null = null;

export function initLogger(level: LogLevel = 'info') {
  baseLogger = pino({
    level,
    base: undefined,
    messageKey: 'message',
    timestamp: pino.stdTimeFunctions.isoTime,
  });
  return baseLogger;
}

export function getLogger(bindings?: Record<string, unknown>): PinoLogger {
  if (!baseLogger) {
    initLogger('info');
  }
  return bindings ? (baseLogger as PinoLogger).child(bindings) : (baseLogger as PinoLogger);
}