# wellrez

## Overview

A facility booking system for wellness centers. Guests book time slots using
a personal access code on a public-facing site; operators manage bookings and
day locks through a separate admin panel. Confirmed bookings automatically
provision temporary passcodes on physical smart locks, so a booking is also a
door-access grant — no manual key handoff. The system also gives operators
a tool-using AI agent for managing the facility in natural language and sends
email/SMS notifications for booking events.

## Tech stack

- Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS + DaisyUI
- Jotai for client state, `aws-amplify` GraphQL client, `react-oidc-context`
  for Cognito authentication
- AWS AppSync (GraphQL API), Python 3.14 Lambda resolvers via AWS Lambda
  Powertools' `AppSyncResolver`, Pydantic v2 request/response models
- DynamoDB (single-table design, streams enabled), TTLock API for smart-lock
  integration, Amazon Bedrock (Claude) for the operator agent, SES/SNS for
  notifications
- Backend deployed with AWS SAM, frontend deployed with SST v3
  (`sst.aws.Nextjs`, OpenNext)
- Vitest + Testing Library (unit), Playwright (e2e), Biome (lint/format),
  Ruff (Python), Sentry for error monitoring on every Lambda

## Architecture

```mermaid
flowchart TB
    subgraph client["Next.js app — one deployment, hostname-routed"]
        UI["React UI<br/>(guest site + admin panel)"]
    end

    UI -->|"GraphQL (Amplify client)"| APPSYNC["AppSync GraphQL API<br/>(API key + Cognito/IAM auth)"]

    APPSYNC --> RESOLVER["wellrez resolver<br/>(single Lambda, most fields)"]

    RESOLVER --> DB[("WellRezDataTable<br/>DynamoDB, single-table + 2 GSIs")]
    RESOLVER --> BEDROCK["Amazon Bedrock<br/>(Claude — operator agent, tool use)"]
    RESOLVER --> NOTIFY["SES / SNS<br/>email + SMS"]

    DB -->|DynamoDB Stream| STREAM["booking stream handler"]
    STREAM --> TTLOCK["TTLock API<br/>(smart-lock passcodes)"]
    STREAM -.on failure.-> DLQ["SQS DLQ"]

    SCHED["passcode scheduler<br/>(EventBridge, every 5 min)"] --> TTLOCK
    CLEAN["passcode cleaner"] --> TTLOCK
    POLL["unlock-record poller"] --> TTLOCK
    TTLOCK -->|webhook| CALLBACK["callback handler<br/>(API Gateway)"]
    CALLBACK --> DB
```

## Components

- **Next.js frontend** — a single deployment serving two experiences: guest
  booking and admin management, split by hostname via edge middleware rather
  than as two separate apps.
- **AppSync GraphQL API** — dual auth: API key for guest flows, Cognito User
  Pools + IAM for authenticated admin flows, on one schema.
- **Resolver Lambda** — handles nearly every GraphQL field (bookings, day
  locks, audit events, the operator agent) through one function, with a
  permissions module enforcing per-facility/per-code access against Cognito
  claims. One field (`notifySlotFreed`) bypasses it entirely via a no-op
  AppSync JS resolver, used purely to fan out a subscription event.
- **WellRezDataTable** — single-table DynamoDB design with two GSIs, TTL, and
  streams enabled; the source of truth for bookings, day locks and audit
  events.
- **TTLock integration** — a stream handler that turns booking writes into
  smart-lock passcodes, plus scheduled maintenance Lambdas (passcode
  scheduling/cleanup, unlock-record polling) and a webhook receiver for
  TTLock's own unlock-event callbacks.
- **Operator agent (Rezzy)** — a Bedrock/Claude tool-use loop invoked from
  inside the resolver Lambda, not called directly from the client; its tools
  act on live facility data through the same services as the API.

## Key decisions & trade-offs

**One resolver Lambda for (almost) every field, not one per field.**
Nearly all AppSync fields route through a single Lambda using Powertools'
decorator-based dispatch (`@app.resolver(type_name, field_name)`). This keeps
deployment surface and cold-start count small at the cost of a larger single
deployable — a reasonable trade for an API this size, where per-field Lambdas
would mostly duplicate the same permission-checking and DynamoDB access code.

**Decoupling booking writes from physical lock provisioning.**
Creating a booking and provisioning a door passcode are two different
failure domains — TTLock's API can be slow or briefly unavailable without
that being the guest's problem. Bookings are written to DynamoDB directly;
a stream handler picks up the change asynchronously and talks to TTLock,
with a dead-letter queue and bounded retries so a TTLock outage produces a
retryable, observable failure instead of a failed booking.

**Multi-tenant-by-hostname instead of two apps.**
Guest and admin are the same Next.js build, differentiated only by an edge
rewrite keyed on hostname. This avoids maintaining two deployments and two
sets of shared UI/data-fetching code for what is fundamentally one
application with two audiences.

**The AI assistant lives server-side, not in the client bundle.**
The chat feature is a resolver field, not a client-side call to Bedrock —
model access, tool definitions, and any facility-specific context stay in
the Lambda. The client only ever sees a GraphQL `chat` mutation, the same
shape as every other field.

**Rezzy is a tool-using agent for operators and admins.**
It works on live facility data: lists bookings and stats, cancels bookings,
rotates, locks and unlocks passcodes, clears day locks, changes booking
cooldowns, and (admin only) locks the whole facility or emails a CSV report.
The model chooses which tools to call and in what order. Domain errors, like
a booking that no longer exists, come back to it as tool results, so it can
explain them instead of failing.

**Permissions are enforced server-side, not by the prompt.**
The model only sees tools allowed for the caller's role, and the executor
checks the role and passcode ownership again before running anything. A
prompt injection can't do more than the user could do directly. Reports
always go to the signed-in user's own address.

**Every write needs a confirmation.**
The agent states exactly what it will do and waits for a plain "yes". This
guards against misread requests rather than attacks; the security boundary
is the permission check above, so the confirmation can live in the prompt.

## Notable bugs & fixes

**A real double-booking race condition.** The original `create_booking` did
a plain `put_item` with no condition — two guests hitting the same slot at
the same moment could both succeed, with the second write silently
overwriting the first. Fixed with a `ConditionExpression` requiring the
slot's primary key not already exist, raising a dedicated
`SlotNotAvailableError` on collision instead of overwriting.

**A token-refresh bug that took three fixes to fully resolve.** TTLock token
refresh started failing with a validation error because the refresh code
rebuilt credentials from an unset local parameter instead of the value
actually loaded from storage — a variable-shadowing bug. Fixing that exposed
a worse problem underneath: any refresh failure crashed the whole Lambda,
even when the current token still had hours of validity left, so a fallback
to the still-valid token was added. That in turn showed the refresh buffer
(24h against a 90-day token lifetime) was too tight to give the new fallback
logic room to work during an extended TTLock outage, so it was widened to
7 days — three commits, three layers of the same underlying problem.

**The chat assistant occasionally hallucinated a PIN it never returned.**
The `rotate_code` tool's actual result was being overwritten by a generic
"Done." closing line in the assistant's response, so the model would
sometimes state a passcode it had never actually received from the tool.
Fixed by making sure the tool's real output reaches the final response; a
related prompt-injection gap — hybrid messages mixing a legitimate booking
request with off-topic content — was closed at the same time.
