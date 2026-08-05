# iepioe

## Overview

The public website of Izba Energetyki Przemysłowej i Odbiorców Energii (the
Chamber of Industrial Energy and Energy Consumers), a Polish organization
representing industrial electricity and gas consumers. Beyond standard
content (news, board/member pages), it publishes a live market-data section
with charts and reports — which it doesn't generate itself, but pulls in
from [analytics-platform](../analytics-platform/ARCHITECTURE.md).

## Tech stack

- Nuxt 4, Vue 3, TypeScript, Tailwind CSS v4
- `@nuxt/content` v3 as a file-based, Zod-validated CMS for news/member/board
  content; statically generated (`nuxt generate`)
- FormKit + Zod for forms, Cloudflare Turnstile for CAPTCHA, AWS SES (via
  Vercel OIDC federation) for the contact form
- Biome for lint/format, deployed on Vercel

## Integration with analytics-platform

The market-data section doesn't call an API in the usual sense — it embeds
assets that `analytics-platform` publishes as static files to S3/CloudFront,
referenced purely by a URL naming convention:

```mermaid
flowchart LR
    subgraph analytics["analytics-platform"]
        CHARTS["analytics-charts"]
        REPORTS["analytics-weekly-report /\nanalytics-excel-export"]
    end

    CHARTS -->|publishes static HTML| CDN1["S3 + CloudFront\n(charts)"]
    REPORTS -->|publishes index + files| CDN2["S3 + CloudFront\n(reports)"]

    CDN1 -->|"iframe src (client-side)"| SITE["iepioe"]
    CDN2 -->|"fetched via server-side\nproxy route"| SITE
```

- **Charts** — a `VChart` component builds an iframe `src` by concatenating
  a runtime-configured base URL with a fixed path prefix and a chart name
  (e.g. `entsoe_day_ahead_prices`, `pse_cen`, `eex_tge_futures_ey`), plus a
  cache-busting parameter. Each name maps directly to one of the ingestion
  services in analytics-platform — the chart is a pre-rendered HTML page,
  not data fetched and rendered client-side.
- **Reports** — a composable fetches a JSON index (e.g. the current week's
  available reports) through a same-origin Nitro API route, which proxies
  the request server-side to the reports CDN. The selected report is then
  rendered in an iframe. The server-side hop exists purely to avoid exposing
  the raw CDN listing directly to the client.

The coupling is deliberately loose: no shared SDK, no typed contract, no
authentication — just a documented path convention (`<site>/<chart-name>.html`,
`<site>/weekly/index.json`) that both sides agree on. That keeps
`analytics-platform` free to redeploy without ever touching this site, at the
cost of nothing enforcing the naming convention beyond discipline.

## Live site

[iep.org.pl](https://iep.org.pl)
