import { getLogger } from './logger.js';

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export interface ExecuteInput {
  jobId: string;
  modelName: string;
  modelVersion?: string;
  inputPath?: string;
  outputDir?: string;
}

export async function execute(input: ExecuteInput): Promise<void> {
  const log = getLogger({ jobId: input.jobId });
  const start = Date.now();
  log.info({ model: input.modelName, version: input.modelVersion, inputPath: input.inputPath, outputDir: input.outputDir }, 'Execution started');
  await sleep(5000);
  const elapsedMs = Date.now() - start;
  log.info({ elapsedMs }, 'Execution finished');
}