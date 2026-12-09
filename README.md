# CrisisSense

[Open the live CrisisSense demo](https://crisissense-wheat.vercel.app/)

**Challenge vertical** · Crisis and disaster response. The Hack2skill challenge is **CrisisSense: AI Emergency Triage Command Center**.

CrisisSense is an AI emergency triage command center for operators responding to simulated floods and cyclones in Haldia. It turns English, Hindi, Bengali, romanized, and mixed-language citizen reports into a ranked queue. Operators can inspect source evidence, correct an extraction, and verify an incident before using it to inform an action.

**Decision-support prototype. Use synthetic reports only. For real emergencies, contact your local emergency service.**

## Try the workflow

1. Open **Command Center** and select the critical Haldia Township incident. Switch between its source reports and select a factual field to highlight its evidence.
2. In **Report Intake**, paste a single report or one report per line. Try a report with no location. The queue retains the severity and displays the verification requirement.
3. In **Verification Desk**, edit or review the report and confirm a catalog location. The **Incident Map** only plots operator-confirmed matches.
4. In **Simulate Night**, play or step through the cyclone replay. Toggle the forced outage to see provisional triage. The replay uses a separate workspace, so the briefing is preserved.
5. Open **Resource Planner** to examine priority-ordered suggestions and shortages. Open **Trust Lab** for measured results.

## Architecture

| Stage | Behavior |
| --- | --- |
| Extractor | The [shared intake pipeline](lib/analyze.ts) masks messages, screens obvious instruction-like text, and requests structured data from Gemini. Zod validates the response and the batch count. |
| Prioritizer | Deterministic rules rank the grounded hazard and injuries. If those rules find immediate danger and the Gemini extraction leads to a lower priority, the report stays Critical and goes to operator review. Confidence affects the review flag independently of severity. |
| Deduper | Requires compatible location evidence, the same hazard, a 60-minute window, and either identical report text or corroboration by scene and headcount. It preserves the source reports and treats ambiguous matches as separate incidents. |
| Planner | Maps grounded hazards and explicit requests to suggested resources, then models one unit per incident and resource as a simple capacity estimate. Operators control all actions. |
| Auditor | Checks quotations and supported values before priority and fusion. It withholds unsupported fields, flags suspicious and provisional reports, and records review actions. |

The versioned Gemini prompt lives in [agents/extractor-v1.ts](agents/extractor-v1.ts). [The stage policies](prompts/v1/README.md) document inputs, acceptance rules, and fallback behavior. The prompt sends the messages as data, requires one result per message in order, and requires a contiguous source quotation per extracted fact. It has no access to tools, routing, or dispatch. The frontend renders messages as text and the server adds a nonce-based script policy. Queue state, masked source messages, and audit events are stored in the current browser's IndexedDB. This prototype uses session-local operator state.

Intake and operator retries use the same [analysis API client](lib/analysis-client.ts) to validate server responses. If a successful response is incomplete, intake retains every message using provisional triage. The [replay controller](components/use-replay.ts) owns playback and the temporary replay queue, while the live workspace owns persisted incidents.

**Stack** · Next.js App Router, TypeScript, React, Gemini via the Google GenAI SDK, Zod, IndexedDB, Leaflet and OpenStreetMap, Upstash Redis, Vitest, and Playwright. The dashboard UI includes English, Hindi, and Bengali controls. Voice transcription requires browser support, a secure context, and microphone permission. The browser may use its speech service.

## Run locally

Requires Node.js 22 or newer and npm.

```sh
npm ci
npm run dev
```

Open `http://localhost:3000`. The sample queue, verification, map, fallback, and replay work without credentials. To enable Gemini, copy [.env.example](.env.example) to `.env.local`, set `GEMINI_API_KEY`, and use `GEMINI_MODEL=gemini-3.5-flash-lite` to match the saved benchmark. Keep secrets in the server environment. Production model requests require the Redis URL and token for the shared quota. A missing limiter or unavailable provider puts new reports into provisional triage.

```sh
npm run check
npm test
npx playwright install chromium
npm run test:browser
npm run build
npm run evaluate
npm run evaluate -- --gemini
```

The benchmark measures priority performance, critical recall, extraction accuracy, known-field coverage, and unsupported claims. It uses 150 baseline messages with three correlated language variants per scenario, plus 24 stress cases written after tuning the fallback. The Trust Lab shows both the aggregate results and the stress group separately. The Gemini prompt excludes benchmark examples.

`npm run evaluate -- --gemini` requires a Gemini key and measures the combined pipeline with Gemini, the Critical safeguard, and provisional triage. The saved run reached 93.1% priority accuracy on 174 synthetic reports and caught 44 of 45 critical reports (97.8% recall). The `pipelineFailures` counter records the 60 cases where Gemini failed to provide an extraction and the rules handled the report. The evaluation uses the same intake logic as the app and bypasses the shared API rate limiter. [Baseline labels](datasets/labeled.ts) · [Stress labels](datasets/stress.ts) · [Fallback results](datasets/fallback-results.json) · [Combined results](datasets/gemini-results.json)

## Deploy to Google Cloud Run

The [Dockerfile](Dockerfile) builds a standalone Next.js server. Its runtime listens on `0.0.0.0:$PORT` and runs as a non-root user. Use a billing-enabled Google Cloud project with [Cloud Run source build permissions](https://docs.cloud.google.com/run/docs/deploying-source-code#before_you_deploy_with_build). Open Cloud Shell and run the command from the repository root. Replace `YOUR_PROJECT_ID` and `RUNTIME_SERVICE_ACCOUNT_EMAIL` with your project ID and the email of the service account that will run the app.

Create the three secrets named in the command and grant that service account [Secret Manager Secret Accessor](https://docs.cloud.google.com/run/docs/configuring/services/secrets#required_roles) on those secrets.

```sh
gcloud run deploy crisissense \
  --source . \
  --project YOUR_PROJECT_ID \
  --region asia-south1 \
  --service-account RUNTIME_SERVICE_ACCOUNT_EMAIL \
  --allow-unauthenticated \
  --max-instances 2 \
  --set-env-vars "GEMINI_MODEL=gemini-3.5-flash-lite" \
  --set-secrets "GEMINI_API_KEY=crisissense-gemini:latest,UPSTASH_REDIS_REST_URL=crisissense-redis-url:latest,UPSTASH_REDIS_REST_TOKEN=crisissense-redis-token:latest"
```

For a fallback-only public preview, omit the secret-mapping argument. The production API uses a shared budget of 36 reports per minute and 600 reports per UTC day. Open the deployment URL in a signed-out browser. Check `/api/health` for `liveConfigured: true`, then submit a synthetic report and check the incident detail for **Gemini analysis**.

## Assumptions

- This is a single-operator demo. Real-world incident handling requires shared authenticated state, stronger privacy controls, and validated operational policies.
- The synthetic map uses approximate coordinates from a small curated Haldia catalog. Unknown locations remain unplotted.
- Masking covers common identifier formats and explicit name patterns. The app requests synthetic data because pattern-based masking cannot reliably cover every identity or address.
- Fallback rules intentionally abstain on unfamiliar or conflicting claims. Resource suggestions use a simple unit estimate and require operator judgment.
