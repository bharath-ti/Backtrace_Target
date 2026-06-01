# backtrace-target

`backtrace-target` is a small Express checkout service designed to intentionally fail in predictable ways for incident-response testing.

## Local development

1. Install dependencies:
   - `npm install`
2. Start the service:
   - `npm start`
3. Trigger a known failure:
   - `curl -X POST http://localhost:3000/fail/code-bug -H "content-type: application/json" -d "{}"`

The service runs on `http://localhost:3000` by default.

## Endpoints

### Healthy endpoints

- `GET /healthz` - returns `{ "ok": true }`.
- `POST /checkout` - accepts `{ userId, amount, currency }` and returns a confirmed order.

### Failure endpoints and classifications

- `POST /fail/code-bug` - throws a real `TypeError` from application code (`src/routes/failures.js`) to simulate a code defect.
- `POST /fail/dependency` - throws `ECONNREFUSED` for a mocked Stripe call, representing an external dependency outage.
- `POST /fail/saturation` - blocks CPU for ~3 seconds, logs a slow request warning and saturation error, then returns `503`.
- `POST /fail/random` - randomly executes one of the three failure scenarios above.

## Load generator

Run all commands from the repository root.

- Steady traffic (~2 req/sec, mostly healthy):
  - `npm run loadgen -- --url http://localhost:3000 --mode steady`
- Burst traffic for one failure type (20 requests in ~10 seconds):
  - `npm run loadgen -- --url http://localhost:3000 --mode burst-code-bug`
  - `npm run loadgen -- --url http://localhost:3000 --mode burst-dependency`
  - `npm run loadgen -- --url http://localhost:3000 --mode burst-saturation`

## Log file output and deployment recording

- Logs are written to `./logs/app.jsonl` in addition to stdout.
- The log file is JSON-lines format (one JSON object per line).
- After committing, run `npm run record-deploy` to record a deployment event.
- `deployments.json` stores deployment history that the agent uses for suspect commit correlation.

When running in Docker, mount the logs directory so entries appear on your host machine:

```bash
docker compose up -d --build
```

Or with plain Docker:

```bash
docker run -d --name backtrace-target -p 3000:3000 -v "%cd%/logs:/app/logs" backtrace-target-ti:local
```

Without the volume mount, logs are written inside the container at `/app/logs/app.jsonl` only.
