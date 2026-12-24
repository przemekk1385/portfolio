# parrot

> Retired in December 2026: ESPHome boards took over the lamps, see
> [parrot-ha](../parrot-ha/ARCHITECTURE.md). This page describes the service
> as it was in its final form.

## Overview

A home-automation side project that replaced two 433 MHz LED remotes with a
Raspberry Pi. A CC1101 radio module cloned the remotes' fixed-code protocol,
and a small service offered both lamps to Home Assistant over MQTT: a
dimmable one and a CCT one (2700-6500 K). parrot was a plain controller -
the lighting scenes (a cool-to-warm evening, two sunrise-style mornings)
lived in Home Assistant. It also listened to the real remotes, so pressing a
button by hand didn't leave Home Assistant believing something false. It
ran every day at home, without any cloud.

## Tech stack

- Python 3.14 on a Raspberry Pi 4, `asyncio`, a systemd service
- CC1101 sub-GHz transceiver: register configuration over SPI (`spidev`),
  on-air data bit-banged on a GPIO pin (`RPi.GPIO`), received edges with
  kernel timestamps (`gpiod`)
- `aiomqtt`; Mosquitto and Home Assistant in Docker on the same Pi
- `rtl_433` + an SDR dongle for capturing and measuring the original remotes
- `uv` for dependency management and deployment, `loguru` for logging
- pytest with `pytest-mock`, 99% coverage without hardware; ruff, ty;
  GitHub Actions CI

## Architecture

```mermaid
flowchart TB
    HA["Home Assistant<br/>(scenes as packages)"] <-->|MQTT discovery,<br/>commands, state| BROKER["Mosquitto"]
    BROKER <--> CLIENT["MqttClient"]

    CLIENT --> MLAMP["MqttLamp<br/>(topics, payloads)"]
    MLAMP --> LAMP["Lamp<br/>(assumed state, in_sync)"]
    LAMP --> REMOTE["LedRemote<br/>(buttons, slider)"]
    REMOTE -->|Command + Future| WORKER["radio worker<br/>(one per process)"]
    WORKER -->|Frame → pulses| RADIO["CC1101"]
    RADIO -->|OOK @ 433 MHz| LIGHTS["LED lamps"]

    PILOT["real remotes"] -->|OOK @ 433 MHz| RADIO
    RADIO -->|GDO0 edges| DECODER["Decoder"]
    DECODER -->|received frames| CLIENT
```

## Components

- **`radio`** - the hardware and the protocol. `CC1101` owns SPI and the
  data pin as a context manager; `Frame` turns a button value into a
  checksummed code and pulse-width-encoded pulses; the radio worker is the
  only code that touches the radio - it transmits queued commands and
  listens in between; `Decoder` turns received edges back into frames;
  `lock` keeps a second process (a manual send script) off the radio.
- **`lighting`** - what the lights do. `LedRemote` exposes the buttons and
  maps a domain value (percent, kelvin) onto the remotes' shared slider byte
  range. `Lamp` pairs a remote with the lamp's assumed state: `apply(state)`
  sends only what changes, `receive(value)` takes what the real remote sent.
  `DimmableLamp` sets brightness by slider, `CctLamp` by relative steps.
- **`mqtt`** - the lamps in Home Assistant. `MqttLamp` builds the discovery
  config, payloads and a sync sensor per setting; `MqttClient` restores the
  retained state, announces the lamps, applies commands and received frames,
  and reconnects on its own.
- **Scenes** - Home Assistant scripts and their automations, kept in the
  repo as packages and mounted read-only into the container. Their steps are
  computed from start and end values and times; parrot rounds them to what
  the lamp can actually do.

## Key decisions & trade-offs

**Timing measured, not taken from a datasheet.** The remotes' protocol was
reverse-engineered by capturing real button presses with `rtl_433` and
measuring pulse widths, sync lengths and bit periods. The carrier is set
about 50 kHz below the intended frequency, an empirical correction for the
module's crystal offset. The register table was cross-checked against an
existing open-source driver rather than derived from the datasheet alone.
The CCT lamp was measured too, by eye: its controller flickers at some
colour temperature and brightness combinations, so 110 of them were checked
and for a while only the colour temperatures that never flickered were sent.
Its successor measures the flicker with a light sensor instead.

**A plain controller; automation in Home Assistant.** parrot used to run its
own scenes from the clock, the sun and a forecast of sunlight on the
windows, with its own web panel. All of that went: Home Assistant already
has scheduling, sun triggers and a UI, and keeping both meant coordinating
scenes with manual commands. The lamps are offered through MQTT discovery,
one topic per setting with a bare value - the JSON schema was tried first
and dropped, since Home Assistant sends only the fields that changed and
that needed partial models and merging.

**One radio, one owner.** The CC1101 and its data pin are a single shared
resource: two writers interleave their pulses into garbage. Between
processes a `flock` refuses the second one; inside the process only the
radio worker transmits. Remotes put a command with a `Future` on its queue
and await it, so a transmit error reaches whoever sent the command.

**`asyncio`, not threads.** A "1" bit is a 224 µs pulse. With threads, a
second thread waking up mid-frame can hold the GIL for milliseconds and
stretch that pulse into something the receiver rejects. With `asyncio`,
`transmit()` stays synchronous and blocks the event loop for the ~60 ms of
a frame on purpose: nothing can run mid-frame, and anything else waits at
most one frame. Receiving follows suit - edges are read in the event loop
with kernel timestamps, so no thread competes with the transmit timing.

**A minimum interval per receiver, awaited.** Receivers need time between
frames. The worker enforces a minimum gap per remote since its previous
frame, awaiting only the remainder - callers never add technical pauses,
and two lamps don't slow each other down.

**No feedback channel, so assume and repeat.** The link is one-way: nothing
confirms a frame arrived. The state is optimistic - published retained
after every change and restored from the broker after a restart without
sending anything. On, off and the absolute sliders are sent three times (a
lost "off" would leave the light on all night). Relative brightness steps
are never repeated, since the lamp might count a repeat twice; instead,
steps that end on an end stop add a margin, which beyond the stop does
nothing. A dragged slider's burst of commands is coalesced and only the
last one is applied.

**Listen to the real remotes instead of counting their steps.** A held
button repeats its frame every ~72 ms while the lamp moves a step every
~0.35 s, so received steps can't be counted reliably. On and off update the
state directly. Anything else only marks the setting it changes as out of
sync; the next command then sets it from a known point - the CCT lamp's
brightness from a sure minimum, the sliders directly. Home Assistant shows
out-of-sync settings as problem sensors on the lamp's device.

**Tests without hardware.** `RPi.GPIO` refuses to even import off a Pi, so
the test suite replaces the hardware modules with stubs before import,
checks the driver against mocked SPI/GPIO calls, drives the worker with an
autospec radio, and talks to a mocked MQTT broker. The decoder is tested on
synthetic edges with jitter and surrounding noise.

## Notable bugs & fixes

**The last bit before a sync pulse needs its gap too.** Skipping the gap
after the final bit of a block - it looked redundant, since a sync pulse
follows anyway - silently corrupted every transmission. Each bit now always
gets its full period, whatever follows it.

**Two schedules, one minute, one radio.** In the cron era both morning
scenes started at the same time, each opening and resetting the radio on
its own. The problem surfaced not from a visible failure but while
refactoring the radio into a shared resource and asking who owns it. It is
what led to the single radio owner described above.

**Silence is not deafness.** Long stretches without received edges looked
like a receiver that had stopped working, and a watchdog restarting it
after silence was tried. It changed nothing: the demodulator simply holds
its output low when no transmitter is on air, and real frames kept
arriving. The watchdog was dropped.

**One sync flag was too coarse.** At first a single flag marked the whole
CCT lamp as changed by the remote, so moving its colour-temperature slider
by hand made the next command reset the brightness too - all the way down
and back up. Tracking sync per setting fixed it: only what the remote
actually changed is set again.
