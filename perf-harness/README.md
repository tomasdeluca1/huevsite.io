# Huevsite Lighthouse baseline — harness v2

This is an evaluation harness, not part of the app or its deployment. Run it on the
same idle machine, with the same browser, Node version and Supabase dataset for
each experiment. Do not treat small score deltas inside the observed spread as
improvements without repeating the measurement.

Tomás approved the one-time change to 15 runs per page and layout-shift
capture. Version 2 is now frozen for optimization experiments; v1 reports
are historical and are not the v2 gate.

## Run

From the repository root, with Node 22.24.0 and Chrome for Testing
156.0.8078.47 (the baseline versions):

```sh
npm ci
npm ci --prefix perf-harness
export CHROME_PATH=/path/to/chrome
node perf-harness/measure.mjs --target local --output local.json
node perf-harness/measure.mjs --target live --output live.json
```

Use a trusted Supabase instance with the schema, a representative dataset and
public profile `tomidelu` for the local evaluation. Load credentials through your
normal local environment setup; do not commit them. Local mode runs `npm run
build` (the app's `next build`) followed by `next start` in production on
`localhost:3000`. Leave port 3000 free: the app reserves that exact hostname
and port in its middleware. Live mode needs no app build or app credentials;
you can skip root `npm ci` for live-only runs. Verify harness math with
`npm test --prefix perf-harness`.

## Method

- Warm each route once, then run Lighthouse 13.0.1 Performance only with its
  default mobile viewport, simulated network and CPU throttling. Audit `/` then
  `/tomidelu`, 15 sequential navigations each, with a new headless Chrome
  process and empty profile every time. Seed only the locale (`en`) and the
  existing landing A/B variant (`identity`); this keeps the content variant
  fixed while the browser cache stays cold.
- First-load JS: Lighthouse's successful, completed HTTP(S) JavaScript
  responses during the navigation, same- and third-party, deduplicated by URL.
  Sum each observed decoded response body independently gzipped at level 6;
  1 KB = 1,000 bytes. This is a gzip-equivalent body size, not a wire-byte
  estimate (which can include headers and Brotli). Inline JS is part of HTML
  and not counted; requests after Lighthouse's capture window are not counted.
  A missing body makes that run's JS value unavailable rather than undercounting.
- The report file and stdout retain all 15 runs and the median/min/max for each
  metric. The stderr table reads as median (min–max), plus [p25–p75] for
  Performance (linear interpolation between sorted scores). If `--output`
  is omitted, the file defaults to `perf-local.json` or `perf-live.json`.
- Each scoring navigation saves its CLS and all Chromium `LayoutShift`
  events in its own JSON under the report's sibling `<stem>.traces/` directory.
  The report links each trace and flags run numbers with CLS > 0.1.
  Events include Chromium trace-clock microseconds, weighted shift score,
  recent-input and main-frame flags, and affected node selectors and raw
  [x, y, width, height] rects. Selectors are null when the node cannot be
  resolved. Raw events include shifts Lighthouse may exclude from CLS;
  the Lighthouse audit's possible causes are retained without markup or URLs.
- A failed build, invalid route, audit or missing JS total exits nonzero and
  is surfaced in the report.
  Elapsed time includes the build (local), startup, warmups, audits and teardown,
  but not dependency installation. Measure the targets serially to avoid CPU
  contention, and note whether the Next build cache was already populated.
- Live DB content, deployment changes, third-party responses and hosting latency
  are not controlled by the harness; live is a reference, not the experiment
  gate.

## Recorded v2 baseline (15 runs)

2026-12-14 UTC, local app source `44b5e2a`, Node 22.24.0 and Chrome
156.0.8078.47. Performance is median (min–max) [p25–p75]; other metrics
are medians.

| Target | Page | Performance /100 | LCP ms | TBT ms | CLS | JS gzip KB |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Local | `/` | 62 (54–85) [58.5–77] | 8,955 | 274 | 0.000 | 448.553 |
| Local | `/tomidelu` | 60 (51–70) [58–67] | 13,105 | 356 | 0.000 | 493.063 |
| Live | `/` | 68 (61–76) [67–69.5] | 7,325 | 220 | 0.000 | 451.079 |
| Live | `/tomidelu` | 43 (39–68) [42–53.5] | 10,185 | 208 | 1.001 | 493.610 |

[Local report](baseline-v2-local.json): **396.3 s**, including a **36.5 s**
production build with a populated Next build cache.
[Live report](baseline-v2-live.json): **409.0 s**.

Live profile CLS exceeded 0.1 in 11 of 15 runs and reached 1.029 in seven.
Each flagged run had a score-1 shift of the profile's `main` to 412 px wide;
the seven 1.029 runs first widened from 312 to 356 px in a separate shift.
Both shifts carry Chromium's recent-input flag; Lighthouse 13 counts such
early events in its viewport adjustment window, so this is not field CLS.
The audit points to the unsized laurel in some of the large shifts, but
[run 1](baseline-v2-live.traces/tomidelu-01.json) shows the large shift with
no audit cause and then a separate 0.001166 laurel-attributed banner shift.
[Local run 11](baseline-v2-local.traces/tomidelu-11.json) has only the small
shift. The traces establish the large shift's geometry and its contribution
to the lab score, not its underlying trigger.

## Historical v1 baseline (five runs)

2026-12-14 UTC, Linux x86-64 with four logical CPUs, local app source
`44b5e2a`. Values are median (min–max) over five runs.

| Target | Page | Performance /100 | LCP ms | TBT ms | CLS | JS gzip KB |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Local (configured Supabase) | `/` | 81 (60–85) | 3,944 (3,657–7,077) | 270 (212–351) | 0.000 (0.000–0.000) | 448.6 (448.6–448.6) |
| Local (configured Supabase) | `/tomidelu` | 61 (57–66) | 13,114 (11,427–13,224) | 373 (339–487) | 0.000 (0.000–0.000) | 493.1 (493.1–493.1) |
| Live | `/` | 70 (69–71) | 7,010 (5,237–7,204) | 204 (166–228) | 0.000 (0.000–0.000) | 449.1 (449.1–449.2) |
| Live | `/tomidelu` | 43 (42–45) | 7,953 (7,625–11,141) | 196 (141–237) | 1.029 (1.000–1.029) | 493.6 (493.6–493.7) |
| Local (placeholder smoke test) | `/` | 87 (85–88) | 3,616 (3,349–3,846) | 186 (178–198) | 0.000 (0.000–0.000) | 448.6 (448.6–448.6) |
| Local (placeholder smoke test) | `/tomidelu` | — | — | — | — | — |

The [full configured local measurement](baseline-local.json) took **136.1 s**,
including a **40.3 s** production build with a populated Next build cache.
This is the historical v1 local reference, not the v2 gate.
The [full live measurement](baseline-live.json) took **144.4 s**.
The [earlier partial local measurement](baseline-local-placeholder.json) took
**68.6 s**, including a **31.5 s** build with a populated Next build cache.
That profile warmup returned HTTP 404, so the harness did not audit an error
page.

## Local environment requirements

The configured local run used real `NEXT_PUBLIC_SUPABASE_URL` and
`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY` (bound from
`NEXT_PUBLIC_SUPABASE_ANON_KEY`) plus the server-only
`SUPABASE_SERVICE_ROLE_KEY`. The public profile's metadata and page both call
`profileService.getProfile()`, which reads via the service-role client:
some columns selected for rendering are not readable with the public key.
Localhost page views skip the profile analytics write path.

A build with no values failed during Next's page-data collection at the
Resend constructor; Twitter and OpenAI constructors were the next blockers.
The configured measurement still used placeholders for these unrelated
integrations:

- `RESEND_API_KEY` and `OPENAI_API_KEY`
- `TWITTER_API_KEY`, `TWITTER_API_SECRET`, `TWITTER_ACCESS_TOKEN` and
  `TWITTER_ACCESS_SECRET`

The earlier smoke test also used placeholders for all three Supabase
variables, with the URL pointing to an unreachable loopback endpoint.
Anything measured against it is a smoke test only: the local home falls back
to empty DB-backed content, and `/tomidelu` needs a real profile in Supabase.
Do not use the placeholder environment as the reference for optimization.
