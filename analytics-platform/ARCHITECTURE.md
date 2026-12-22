# analytics-platform

## Overview

A serverless platform that ingests European energy-market data (day-ahead
electricity prices, cross-border flows, futures, balancing-market costs, coal
and oil benchmarks) from external sources, stores it in one shared
DynamoDB table, and turns it into three outputs: interactive charts published
to two partner websites, a daily Excel report of balancing costs delivered by
email, and a weekly/daily HTML+PDF market report with AI-generated commentary.
It runs as nine independently deployed repositories — eight application
services plus one shared-infrastructure repo — coordinated entirely through a
shared data store and a versioned internal Python package, with no direct
Lambda-to-Lambda calls between them.

## Tech stack

- Python 3.14 on AWS Lambda, deployed via AWS SAM
- Pydantic v2 for data modeling, `pendulum` for timezone-aware datetimes
  (Europe/Warsaw)
- `boto3` for DynamoDB / SSM, `tenacity` for retry/backoff against flaky
  external APIs
- AWS Lambda Powertools (structured logging, metrics)
- EventBridge Scheduler for cron triggers, DynamoDB as the shared store,
  S3 + CloudFront for published chart assets, SES for email delivery,
  Amazon Bedrock (Claude) for report commentary
- `uv` for dependency management, private packages (`analytics-data`,
  `analytics-utils`) distributed via AWS CodeArtifact as the shared
  data-access layer
- Sentry for error monitoring, wired identically across every function via a
  Lambda layer

## Architecture

```mermaid
flowchart LR
    subgraph sources["External data sources"]
        ENTSOE["ENTSO-E API"]
        PSE["PSE API"]
        OTHER["Other market data"]
        PSCMI["polskirynekwegla.pl\n(unreachable from AWS)"]
    end

    subgraph ingestion["Ingestion — cron-triggered Lambdas"]
        L_ENTSOE["analytics-entsoe"]
        L_PSE["analytics-pse-api"]
        L_OTHER["Other ingestion services"]
        L_RES["analytics-resources"]
        L_PUSH["analytics-resources\nPSCMI push ingestor"]
    end

    PI["Raspberry Pi\n(outside AWS,\nIAM Roles Anywhere)"]

    ENTSOE --> L_ENTSOE
    PSE --> L_PSE
    OTHER --> L_OTHER
    OTHER --> L_RES
    PSCMI --> PI
    PI -- "SigV4-signed push" --> L_PUSH

    DB[("MarketDataTable\n(shared DynamoDB table)")]

    L_ENTSOE --> DB
    L_PSE --> DB
    L_OTHER --> DB
    L_RES --> DB
    L_PUSH --> DB

    subgraph consumers["Consumers"]
        L_CHARTS["analytics-charts"]
        L_EXCEL["analytics-excel-export"]
        L_WEEKLY["analytics-weekly-report"]
    end

    DB --> L_CHARTS
    DB --> L_EXCEL
    DB --> L_WEEKLY

    PKG["analytics-data / analytics-utils\n(CodeArtifact package,\nshared data-access layer)"]
    PKG -. imported at build time .-> L_CHARTS
    PKG -. imported at build time .-> L_EXCEL
    PKG -. imported at build time .-> L_WEEKLY

    S3C["S3 + CloudFront\n(static chart HTML)"]
    SES1["Email (SES)\nExcel attachment"]
    SES2["Email (SES)\nHTML + PDF report"]
    BEDROCK["Amazon Bedrock\n(AI commentary)"]

    L_CHARTS --> S3C
    L_EXCEL --> SES1
    L_WEEKLY --> SES2
    L_WEEKLY <--> BEDROCK

    SITES["iepioe / foeeig\n(partner websites)"]
    S3C -. embedded as iframe .-> SITES
```

## Components

**Ingestion (write to the shared table, cron-triggered only):**
- `analytics-entsoe` — day-ahead prices and cross-border physical flows,
  27 EventBridge schedules covering 13 bidding areas and 8 border pairs.
- `analytics-pse-api` — 7 Polish balancing-market feeds (price forecasts,
  system balance, trading-mode costs) from PSE's official API.
- Two further services — electricity and gas futures and intraday auction
  data, with explicit DST-aware handling of intraday slot shifts.
- `analytics-resources` — ARA coal and Brent crude futures, fetched
  concurrently, plus the Polish PSCMI 1 coal index. PSCMI 1 takes a different
  route: its source can't be reached from AWS, so a Raspberry Pi outside AWS
  fetches it and pushes the data to a second, dedicated ingestor Lambda
  instead (see below).

**Consumers (read from the shared table, never from external APIs directly):**
- `analytics-charts` — generates 12 chart types in 2 color themes as static
  Plotly HTML, published to S3/CloudFront.
- `analytics-excel-export` — daily 8-sheet Excel report of PSE balancing
  costs, emailed via SES.
- `analytics-weekly-report` — daily and weekly HTML+PDF market reports with
  AI-generated commentary (Bedrock/Claude), gated behind a moderator
  approval step before publishing (see below), plus its own
  subscriber-management sub-system (a separate DynamoDB table and an
  unsubscribe Lambda exposed via a Function URL).

**Shared infrastructure (a separate repo, not one of the eight services):**
- Provisions the `MarketDataTable`, publishes its name/ARN via SSM
  parameters that every service reads at deploy time, and owns the
  CodeArtifact repository that hosts the shared `analytics-data` /
  `analytics-utils` packages.

## Key decisions & trade-offs

**One shared table, not one table per service.**
Early on, each ingestion service provisioned and owned its own DynamoDB
table, publishing its name to SSM for any consumer that needed it. As the
platform grew to five ingestion services and three consumers, keeping track
of that many tables and SSM parameters turned into more overhead than the
isolation was buying — the services don't have meaningfully different access
patterns or scaling needs, so they were consolidated into the single
`MarketDataTable` used today, with services distinguished by `pk` instead of
by table. The SSM-based discovery pattern for the table name/ARN was kept
even after consolidation, since it's what keeps consumers decoupled from a
specific stack's outputs rather than a hardcoded table name.

**Coordination through shared state, not shared code or direct calls.**
The eight services never invoke each other and share no application code
beyond a versioned data-access package. They coordinate purely through one
DynamoDB table (referenced via SSM parameters, not hardcoded) and that
package's typed read/write interface. This means any service can be deployed,
rolled back, or rewritten independently without touching the others — the
cost is that understanding the full pipeline requires knowing which `pk`
values each service reads and writes, since there's no shared schema registry
beyond the package itself.

**Build workaround for `uv` + SAM's container-image Lambdas.**
`analytics-weekly-report` needs two Lambdas with different SAM build methods —
Docker multi-stage builds for the report generators (heavy dependencies:
PDF rendering, Bedrock SDK) and a pre-built zip for the lightweight unsubscribe
handler — while sharing one `uv` workspace and lockfile across three internal
packages. SAM's `python-uv` build method assumes one build method per stack,
so the Docker build stage uses `--mount=type=secret` to inject CodeArtifact
credentials without leaking them into image layers or the uploaded
CloudFormation template — a deliberate workaround for a real gap between `uv`
workspaces and SAM's build model, not an accident.

**Concurrent fetching instead of one Lambda per source.**
`analytics-resources` fetches ARA coal and Brent inside a single invocation
via `ThreadPoolExecutor`, rather than in two separate Lambdas with their own
schedules. Both are small, I/O-bound, and share no state, so fanning them out
inside one function avoids an extra Lambda deployment and EventBridge rule for
what is, in practice, one logical "fetch today's commodity benchmarks" job.
PSCMI 1 is the exception, for the reason below.

**A relay for a source AWS can't reach.**
One of `analytics-resources`'s data sources is unreachable from AWS: the TCP
connection never completes, so no Lambda can fetch it directly. Running the
fetcher on a non-AWS host solves reachability, but raises a second problem: how
that host authenticates to a service that only accepts calls from IAM
principals, without embedding long-lived AWS credentials on a device outside
the cloud. The answer is IAM Roles Anywhere: the device holds a certificate
issued by a private CA, trades it for short-lived AWS credentials via a
credential helper, and SigV4-signs a push to a dedicated Lambda Function URL —
the device never holds anything more sensitive than a certificate, and revoking
access is just retiring that certificate's trust. The trade-off is an extra
piece of physical infrastructure and a manual PKI step (issuing the device's
client certificate) instead of a purely cloud-native pipeline — accepted
because it's the only way to reach this particular source at all, not a
convenience choice.

**The AI in the weekly report never does arithmetic.**
Report commentary is generated by Claude via Bedrock, but the Lambda computes
every statistic (deltas, IQR-based outlier detection) in Python before
calling the model — the model only receives pre-computed, deterministic
numbers to comment on, never raw price series to summarize or calculate from.
This trades a bit of prompt flexibility for eliminating an entire class of
plausible-looking but wrong numbers before the report reaches an automated
review pass and a human moderator (both below).

**A durable-execution approval gate instead of "generate and send."**
Reports used to go straight from generation to subscriber inboxes. Now
generation, a moderator approval step (email with approve/reject links,
timeout-based auto-rejection), and publication are three stages of one
AWS Lambda Durable Execution run — not three separate Lambdas coordinated
by SQS/Step Functions. A single durable execution can pause for hours
waiting on a human decision and resume exactly where it left off, which
made the approval gate a small addition to the existing report-generation
Lambda rather than a new distributed workflow to build and operate.
Approval also fans out to every partner organization from one generation
run, instead of generating and re-approving the same content once per
organization.

## Notable bugs & fixes

**A silent, reversed cross-border flow direction.** `analytics-entsoe` had
its `eic_from`/`eic_to` mapped backwards onto ENTSO-E's `in_Domain`/
`out_Domain` query parameters, which inverted every import/export value the
service wrote — every flow looked like it was going the opposite way. Nothing
threw or logged an error; it shipped until someone caught it by inspecting
the actual numbers. A reminder that correctness bugs in an ingestion pipeline
are the hardest kind to catch, because they don't fail loudly — they just
quietly lie.

**DST on an intraday market — a workaround for a bug that isn't mine to
fix.** Intraday auction slots shift by an hour on the last Sunday of March and
October. Automating the transition was the original plan, but the source data
is inconsistent on those two days each year, so there's nothing to correctly
parse automatically. The ingestion service now detects those two calendar
dates and deliberately raises instead of ingesting; the two annual transitions
are backfilled by hand. It stays a manual step not because automating it
further would be hard, but because there's no correct automated answer
available from the source.

**A two-day, three-layer build-system debugging arc.** Migrating
`analytics-weekly-report` to a `uv`-based multi-Lambda build surfaced three
distinct failures in quick succession, each with a different root cause:
`uv self update` silently no-oping inside the SAM build container, because
the image's bundled `uv` won PATH priority over a host-mounted one; a
`sam deploy` that walked the entire repo and failed on a broken symlink left
over from an earlier container build, because the `makefile` build method
(used for the zip-packaged unsubscribe Lambda) doesn't rewrite `CodeUri` the
way `python-uv` does; and finally the real fix — the `uv` workspace described
above. Each step was verified with a real local `sam package`/`make build`
run before being called done, and the gotchas were written back into the
project's own documentation afterward rather than left to be rediscovered.

**AI report commentary needed explicit anti-hallucination guardrails.** Even
with deterministic pre-computed statistics (see above), the model still
occasionally invented dates and week numbers, or made qualitative claims the
data didn't support — so the prompts now explicitly forbid date/week-number
hallucination and unsupported qualitative scoring. A related data-quality gap
surfaced at the same time: `NaN` values (from missing PLN→EUR rates on
public holidays) and inconsistent units were reaching the prompt unfiltered;
the model is now told to skip silently on missing data rather than comment
on its own gaps. Rules in a single generation prompt turned out not to be
enough — an inline "self-check" section the model was asked to run on its own
draft did nothing at `temperature=0.2`. Each section comment is now two
Bedrock calls: a generation pass, then a separate, section-agnostic reviewer
pass that re-checks every number and unit in the draft against the same
source data and strips anything still banned (dates, clock times, headings,
non-Latin characters). Splitting generation from review into two calls did
what asking one call to grade itself could not.

**Two independent failures stacked on the same new code path.** Standing up
the Pi-to-Lambda push (see above) surfaced two unrelated bugs back to back,
both invisible until tested against the real, live endpoint rather than
mocks. First, the source site's server doesn't send its intermediate CA
certificate during the TLS handshake — browsers silently paper over this by
fetching the missing certificate themselves, but a plain Python HTTP client
doesn't, so every fetch failed with a certificate-verification error that had
nothing to do with the site's actual certificate being invalid. Second, once
fetching was fixed, the push itself failed: the Lambda Function URL, given a
request with no `Content-Type` header, silently base64-encoded the body
before handing it to the function, and the handler was parsing it as JSON
without checking for that encoding — a documented but easy-to-miss part of
the Lambda proxy-integration event contract. Neither failure showed up in the
test suite, because both only manifest against the real network and the real
Function URL — a reminder that "push it and see" is sometimes still needed
even with solid unit test coverage.
