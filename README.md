# Engineering Portfolio

**Przemysław Kaliś** — Software Engineer, full-stack & cloud architecture (AWS serverless, TypeScript/React)

**[iamkalis.dev](https://iamkalis.dev)**

This repository holds my portfolio site and the architecture documentation it
is built from. The docs describe the design of a handful of production systems
I've built — the problem each one solves, how it's put together, and the
trade-offs behind non-obvious decisions — without exposing the underlying
source, which stays in private repositories.

Each project below has its own `ARCHITECTURE.md` with a diagram, tech stack, and
(for the larger systems) the reasoning behind key technical decisions.

## Projects

| Project | Description | Docs |
|---|---|---|
| [analytics-platform](./analytics-platform/ARCHITECTURE.md) | Serverless platform (8 AWS Lambda services) that ingests European energy-market data, generates charts and reports, and distributes them by email and to partner websites. | [ARCHITECTURE.md](./analytics-platform/ARCHITECTURE.md) |
| [wellrez](./wellrez/ARCHITECTURE.md) | Facility booking system for wellness centers, integrating a GraphQL API, an AI chat assistant, and smart-lock (TTLock) hardware for guest access. | [ARCHITECTURE.md](./wellrez/ARCHITECTURE.md) |
| [aggrego](./aggrego/ARCHITECTURE.md) | Serverless news aggregator for the Polish energy sector — scrapes 15+ sources, extracts full article content, and serves it through a GraphQL API. | [ARCHITECTURE.md](./aggrego/ARCHITECTURE.md) |
| [iepioe](./iepioe/ARCHITECTURE.md) | Public website for an industrial energy consumers' chamber; embeds live market charts and reports published by analytics-platform. | [ARCHITECTURE.md](./iepioe/ARCHITECTURE.md) |
| [foeeig](./foeeig/ARCHITECTURE.md) | Public website for an electricity and gas consumers' forum; same analytics-platform integration pattern as iepioe. | [ARCHITECTURE.md](./foeeig/ARCHITECTURE.md) |

## Also worth a look

**[parrot-ha](./parrot-ha/ARCHITECTURE.md)** — presence sensing, lighting and heating at home, built around Home Assistant: ESP32 boards with custom ESPHome components in C++ that drive 433 MHz lamps and measure and correct a lamp's flicker, a Bluetooth lamp integration in Python that recovers from power cuts on its own, and heating that keeps working when its gateway doesn't.

**[parrot](./parrot/ARCHITECTURE.md)** — parrot-ha's predecessor, now retired: a Raspberry Pi with a CC1101 radio that cloned two 433 MHz LED remotes, offered the lamps to Home Assistant over MQTT and listened to the real remotes to keep their state honest. Low-level rather than cloud work — a protocol reverse-engineered from SDR captures, microsecond pulse timing, a one-way radio link with no acknowledgements, and a concurrency design built around a single shared radio.

**[feelgut](https://feelgut.pl)** — a Nuxt 4 / Vue 3 site for a massage therapy business, built with `@nuxt/content` as a file-based CMS, FormKit + Zod for booking/contact forms, and AWS SES for email delivery. Included as evidence of frontend work rather than a deep architecture case study — the live site is the best way to see it.
