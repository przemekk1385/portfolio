# aggrego

## Overview

A serverless news aggregator for the Polish energy, business and economic
press. It ingests from 15+ RSS/web sources, extracts full article content
(not just RSS summaries), scores new articles by similarity to ones
previously chosen for the newsletter, and exposes everything through a
GraphQL API for browsing, filtering, and emailing curated selections of
articles as a review.

## Tech stack

- Next.js 16 (App Router, static export), React 19, TypeScript
- Jotai for state, `aws-amplify` GraphQL client, Tailwind CSS + DaisyUI,
  `react-markdown` for rendering scraped content
- AWS AppSync (GraphQL API, API-key auth), Python 3.14 Lambdas via AWS
  Lambda Powertools, `trafilatura` for content extraction
- DynamoDB (single-table design with a stream and two GSIs), EventBridge
  Scheduler for ingestion cron, SES for review emails, Amazon Bedrock
  (Cohere multilingual embeddings) for article relevance scoring
- AWS SAM (`python-uv` build method), S3 + CloudFront for static hosting
- GitHub Actions CI/CD with semantic-release, Biome + Vitest (frontend),
  Sentry on every Lambda

## Architecture

```mermaid
flowchart TB
    RSS["15+ RSS / web sources"] -->|hourly, one schedule per feed| INGESTOR["aggrego_ingestor"]
    INGESTOR --> DB[("FeedsTable<br/>DynamoDB + GSI1/GSI2")]
    DB -->|DynamoDB Stream| SCRAPER["aggrego_scrapper<br/>(trafilatura)"]
    SCRAPER -->|content, embedding, score| DB
    SCRAPER --> BEDROCK["Amazon Bedrock<br/>(Cohere embeddings)"]

    UI["Next.js frontend<br/>(static, S3 + CloudFront)"] -->|"GraphQL (Amplify client)"| APPSYNC["AppSync GraphQL API<br/>(API key)"]
    APPSYNC --> RESOLVER["aggrego_resolver<br/>(single Lambda)"]
    RESOLVER --> DB
    RESOLVER -->|submitReview| SES["Email via SES"]
```

## Components

- **`aggrego_ingestor`** — one EventBridge schedule per feed (hourly),
  dict-dispatches to a per-source parser, and writes lightweight article
  stubs to DynamoDB.
- **`aggrego_scrapper`** — triggered by the DynamoDB stream on new/changed
  items, fetches and extracts full article content with `trafilatura`,
  embeds the article via Amazon Bedrock, and scores it by similarity to
  previously-submitted articles before persisting content, embedding and
  score in one write.
- **`FeedsTable`** — single-table DynamoDB store with one GSI for querying
  articles by feed and a second, sparse GSI for querying the newsletter
  submission history used as the scoring reference set.
- **`aggrego_resolver`** — one Lambda handling all three GraphQL operations
  (`getArticles`, `getFeeds`, `submitReview`) via Powertools'
  `AppSyncResolver` decorator dispatch; `submitReview` also sends the
  selected articles as an email digest through SES.
- **Frontend** — a static Next.js export served from S3/CloudFront, using
  Amplify's GraphQL client with configuration fetched at runtime rather than
  baked into the build.

## Key decisions & trade-offs

**Ingestion and content extraction are separate, stream-connected Lambdas.**
Fetching an RSS feed is cheap and fast; scraping and cleaning full article
HTML is slower and more failure-prone (paywalls, layout changes, timeouts).
Splitting them — `aggrego_ingestor` writes a stub, a DynamoDB stream hands it
to `aggrego_scrapper` — means one slow or failing scrape can't delay or block
ingestion of the other 14 sources, and a failed scrape just leaves an item
without full content rather than failing the whole run.

**Deploy-time runtime configuration instead of build-time environment
variables.** The frontend is a static export, but its Amplify/AppSync
endpoint is only known after the backend stack deploys. Rather than
rebuilding the frontend per environment, the deploy pipeline reads the
AppSync URL from CloudFormation stack outputs and generates an
`aws-exports.json` that the app fetches at runtime before configuring
Amplify — the same static build artifact stays portable across
environments.

**One resolver Lambda for all three GraphQL fields.** Same pattern used
elsewhere in this portfolio (see [wellrez](../wellrez/ARCHITECTURE.md) and
analytics-platform's weekly-report service): routing every field through one
Lambda via Powertools' decorator dispatch keeps the deployment small and
avoids duplicating DynamoDB access/permission logic across per-field
functions, at the cost of a single larger deployable.

**Scoring new articles by embedding similarity, not a trained model.**
Goal: surface newly-ingested articles that resemble ones previously chosen
for the newsletter. A classic ML classifier trained on submission history
was rejected — too little labeled data early on, plus an ongoing
training/retraining pipeline is real operational overhead for a young
feature. An LLM-as-judge call per article was also rejected for now — cost
and latency don't scale well against an hourly ingest across 15+ feeds,
though it remains a plausible follow-up for borderline-score articles.
Instead, each article is embedded once at scrape time (Amazon Bedrock,
Cohere's multilingual model) and scored as the mean cosine similarity to
its 10 nearest neighbors among embeddings of previously-submitted articles,
tracked via a sparse GSI keyed on submission date. No training pipeline,
works from day one with only a handful of labeled examples, and the
reference set updates itself automatically as new newsletters go out.

## Notable bugs & fixes

**A test that passed today and would have silently failed months later.**
The test for "skip articles older than N days" built its fixture data once
and asserted against the real wall clock — it worked when written, but with
no code change at all it would eventually have started failing purely from
the passage of time. Fixed by pinning the clock with `time_machine` instead
of relying on `datetime.now()` at test-run time.

**One typo, copied into every schedule.** An extra closing parenthesis in a
`ScheduleExpression` cron string was copied into the CloudFormation
definition for nearly every one of the ~15 per-source ingestion schedules —
a reminder that IaC boilerplate duplication turns a single typo into a
fleet-wide defect that has to be fixed in as many places as it was copied.

**A GSI projection that would have silently shrunk itself within weeks.**
The new scoring feature's reference-set GSI was defined with `ProjectionType:
ALL`, mirroring an existing index. But DynamoDB's 1 MB query page limit
applies before any `ProjectionExpression` is evaluated, and each indexed
item carried its full article (title, scraped content, embedding vector) —
so the intended rolling window of recent submissions would have degraded
into "whichever handful of oldest submissions happen to fit in one page,"
permanently. GSI projections can't be changed after creation, so this had
to be caught before the first deploy; fixed by projecting only the one
attribute the query actually reads.

**A best-effort step that wasn't actually best-effort.** The scoring step
(embed → look up similar articles → compute a score) was designed to never
block content extraction on failure, guarded by a single `except`. But it
only caught one specific AWS SDK exception type — a network timeout or a
malformed API response would have escaped it, and because the Lambda is
driven by a DynamoDB stream with no bounded retry configured, one uncaught
exception could have stalled ingestion for every source for up to 24 hours.
Widened to catch broadly around just that one step, which is one of the few
places a broad exception handler is the right call.
