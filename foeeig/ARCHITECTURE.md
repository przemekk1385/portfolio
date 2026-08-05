# foeeig

## Overview

The public website of Forum Odbiorców Energii Elektrycznej i Gazu, a Polish
federation representing the country's largest industrial electricity and gas
consumers. Like [iepioe](../iepioe/ARCHITECTURE.md), it publishes a
market-data section built entirely from assets generated externally by
[analytics-platform](../analytics-platform/ARCHITECTURE.md) — both sites
share the same integration pattern, built at the same time.

## Tech stack

- Nuxt 4, Vue 3, TypeScript, Tailwind CSS v4
- `@nuxt/content` v3 as a file-based, Zod-validated CMS; statically generated
  (`nuxt generate`)
- FormKit + Zod for forms, Cloudflare Turnstile for CAPTCHA, Cloudflare Web
  Analytics, AWS SES (via Vercel OIDC federation) for the contact form
- Biome for lint/format, deployed on Vercel

## Integration with analytics-platform

```mermaid
flowchart LR
    subgraph analytics["analytics-platform"]
        CHARTS["analytics-charts"]
        REPORTS["analytics-weekly-report /\nanalytics-excel-export"]
    end

    CHARTS -->|publishes static HTML| CDN1["S3 + CloudFront\n(charts)"]
    REPORTS -->|publishes index + files| CDN2["S3 + CloudFront\n(reports)"]

    CDN1 -->|"iframe src (client-side)"| SITE["foeeig"]
    CDN2 -->|"fetched via server-side\nproxy route"| SITE
```

Same mechanism as iepioe: a `VChart` component iframes pre-rendered chart
HTML from a CDN, addressed by a name that maps to one of analytics-platform's
ingestion services (`pse_cen`, `entsoe_day_ahead_prices`,
`eex_tge_futures_ey`, and so on); a report-browsing composable fetches a JSON
index through a same-origin Nitro API route that proxies to the reports CDN
server-side, then renders the selected report in an iframe. No shared SDK or
typed contract — just a path convention both sides honor
(`<site>/<chart-name>.html`, `<site>/weekly/index.json`), which keeps the two
systems deployable independently.

## Live site

[odbiorcyenergii.pl](https://odbiorcyenergii.pl)
