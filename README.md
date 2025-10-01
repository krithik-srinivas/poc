# POC: Task Processing with Queue, Validation, Execution (Standalone)

A standalone TypeScript service that listens to a queue (RabbitMQ or AWS SQS), validates messages against a JSON Schema, simulates execution (5s), and logs in structured JSON. This is a POC to validate architecture, not production code.

## Features
- Pluggable ingress interface (RabbitMQ on‑prem, SQS on cloud)
- Structured JSON logging (pino) with levels and jobId correlation
- JSON Schema (2020‑12) validation via Ajv + custom rule: exactly one outputs[] with kind="result"
- Environment validation at startup; exits non‑zero if invalid
- Dummy execute function (sleep ~5s) with start/end + elapsed time logs

## Requirements
- Node.js >= 18 (tested with Node 23)
- Windows PowerShell supported (paths and examples use Windows style)
- For SQS mode: AWS credentials available via the default credential chain

## Setup
1) Install dependencies:
```powershell
npm install
```
2) Create and edit .env (see .env.example):
```powershell
Copy-Item .env.example .env
```
- Set INFRA_TYPE=on-prem for RabbitMQ or INFRA_TYPE=cloud for SQS
- Set LOG_LEVEL=debug during development
- On‑prem: set RABBITMQ_URL, RABBITMQ_QUEUE (and optionally RABBITMQ_PREFETCH)
- Cloud: set AWS_REGION, AWS_SQS_QUEUE_URL (use credentials via environment/profile)

## Build & Run (recommended)
```powershell
npm run build
npm start
```
Logs appear as JSON lines and include jobId (from payload.id or payload.jobId).


## Sending messages
### RabbitMQ (on‑prem)
- Start RabbitMQ (example with Docker):
```powershell
docker run -it --rm -p 5672:5672 -p 15672:15672 --name rabbit rabbitmq:3-management
```
- Ensure .env has INFRA_TYPE=on-prem and correct RABBITMQ_URL/RABBITMQ_QUEUE.
- Publish a default sample:
```powershell
npm run publish:rabbit
```
- Or publish a file-based sample:
```powershell
npm run publish:rabbit:file
```
The default sample conforms to the schema and includes exactly one outputs[] item with kind=result. See samples/message.json to customize.

### AWS SQS (cloud)
- Ensure .env has INFRA_TYPE=cloud, AWS_REGION, and AWS_SQS_QUEUE_URL.
- Send a sample with AWS CLI (example):
```powershell
aws sqs send-message --queue-url "<your-queue-url>" --message-body file://samples/message.json
```

## Environment variables
- INFRA_TYPE: on-prem | cloud
- LOG_LEVEL: debug | info | warn | error
- RABBITMQ_URL, RABBITMQ_QUEUE, RABBITMQ_PREFETCH (on‑prem)
- AWS_REGION, AWS_SQS_QUEUE_URL (cloud)
- AWS credentials via default chain (env/profile/SSO/role)

## Sample message (valid)
```json
{
  "id": "job-123",
  "version": 1,
  "tenant": "acme",
  "op": { "name": "my-model", "version": "1.0.0" },
  "input": { "mimeType": "video/mp4", "provider": "local_dir", "path": "C:/data/input.mp4" },
  "outputs": [
    { "id": "res-1", "kind": "result", "mimeType": "application/json", "provider": "local_dir", "path": "C:/data/out/result.json" }
  ]
}
```
