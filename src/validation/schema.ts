import Ajv, { type ErrorObject } from 'ajv';
import { getLogger } from '../logger.js';
import schema from '../../schemas/ml-task-v1.json' with { type: 'json' };

export interface ValidationResult {
  ok: boolean;
  errors?: ErrorObject[] | string[];
}

const ajv: any = new (Ajv as any)({ allErrors: true, strict: false, validateSchema: false });
const validate = ajv.compile(schema as any);

function extraOutputRule(data: any): string[] {
  const errors: string[] = [];
  try {
    const outputs = data?.outputs;
    const count = Array.isArray(outputs)
      ? outputs.filter((o: any) => o?.kind === 'result').length
      : 0;
    if (count !== 1) {
      errors.push('outputs must contain exactly one item with kind="result"');
    }
  } catch (e) {
    errors.push('Error evaluating custom outputs rule');
  }
  return errors;
}

export function validatePayload(data: any): ValidationResult {
  const jobId = data?.jobId ?? data?.id ?? 'unknown';
  const log = getLogger({ jobId });
  const ok = validate(data) as boolean;
  const customErrors = extraOutputRule(data);
  if (!ok || customErrors.length > 0) {
    const errors: (ErrorObject | string)[] = [];
    if (validate.errors) errors.push(...validate.errors);
    if (customErrors.length > 0) errors.push(...customErrors);
    log.error({ errors }, 'Payload validation failed');
    return { ok: false, errors: errors as any };
  }
  log.info('Payload validation passed');
  return { ok: true };
}
