# aggrego

## Overview

A serverless news aggregator for the Polish energy, business and economic
press. It ingests from 15+ RSS/web sources, extracts full article content
(not just RSS summaries), and exposes everything through a GraphQL API for
browsing, filtering, and emailing curated selections of articles as a review.

## Tech stack

- Next.js 16 (App Router, static export), React 19, TypeScript
- Jotai for state, `aws-amplify` GraphQL client, Tailwind CSS + DaisyUI,
  `react-markdown` for rendering scraped content
- AWS AppSync (GraphQL API, API-key auth), Python 3.14 Lambdas via AWS
  Lambda Powertools, `trafilatura` for content extraction
- DynamoDB (single-table design with a stream), EventBridge Scheduler for
  ingestion cron, SES for review emails
- AWS SAM (`python-uv` build method), S3 + CloudFront for static hosting
- GitHub Actions CI/CD with semantic-release, Biome + Vitest (frontend),
  Sentry on every Lambda

## Architecture

```mermaid
flowchart LR
    RSS["15+ RSS / web sources"] -->|hourly, one schedule per feed| INGESTOR["aggrego_ingestor"]
    INGESTOR --> DB[("FeedsTable\nDynamoDB + GSI1")]
    DB -->|DynamoDB Stream| SCRAPER["aggrego_scrapper\n(trafilatura)"]
    SCRAPER -->|full article content| DB

    UI["Next.js frontend\n(static, S3 + CloudFront)"] -->|"GraphQL (Amplify client)"| APPSYNC["AppSync GraphQL API\n(API key)"]
    APPSYNC --> RESOLVER["aggrego_resolver\n(single Lambda)"]
    RESOLVER --> DB
    RESOLVER -->|submitReview| SES["Email via SES"]
```

## Components

- **`aggrego_ingestor`** — one EventBridge schedule per feed (hourly),
  dict-dispatches to a per-source parser, and writes lightweight article
  stubs to DynamoDB.
- **`aggrego_scrapper`** — triggered by the DynamoDB stream on new/changed
  items, fetches and extracts full article content with `trafilatura`, then
  updates the item if content is still missing.
- **`FeedsTable`** — single-table DynamoDB store with a GSI for
  querying articles by feed.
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
