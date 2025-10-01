import 'dotenv/config';
import amqplib from 'amqplib';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

function genDefaultPayload() {
  const ts = Date.now();
  return {
    id: `job-${ts}`,
    version: 1,
    tenant: 'acme',
    op: { name: 'my-model', version: '1.0.0' },
    input: { mimeType: 'video/mp4', provider: 'local_dir', path: 'C:/data/input.mp4' },
    outputs: [
      { id: `res-${ts}`, kind: 'result', mimeType: 'application/json', provider: 'local_dir', path: 'C:/data/out/result.json' }
    ]
  };
}

async function loadPayloadFromArg(argPath) {
  const abs = path.isAbsolute(argPath) ? argPath : path.join(process.cwd(), argPath);
  const raw = await readFile(abs, 'utf8');
  return JSON.parse(raw);
}

async function main() {
  const url = process.env.RABBITMQ_URL || 'amqp://guest:guest@localhost:5672';
  const queue = process.env.RABBITMQ_QUEUE || 'ml_tasks';

  let payload;
  const arg = process.argv[2];
  if (arg) {
    payload = await loadPayloadFromArg(arg);
  } else {
    payload = genDefaultPayload();
  }

  const conn = await amqplib.connect(url);
  const ch = await conn.createChannel();
  await ch.assertQueue(queue, { durable: true });
  const body = Buffer.from(JSON.stringify(payload));
  const ok = ch.sendToQueue(queue, body, { contentType: 'application/json', persistent: true });
  if (!ok) {
    // wait for drain
    await new Promise((resolve) => ch.once('drain', resolve));
  }
  await ch.close();
  await conn.close();
  console.log(`Published to ${queue}:`, payload.id || payload.jobId);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});