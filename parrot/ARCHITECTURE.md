# parrot

## Overview

A home-automation side project that replaces two 433 MHz LED remotes with a
Raspberry Pi. A CC1101 radio module clones the remotes' fixed-code protocol,
and scheduled lighting scenes drive the lights through it: a weekday sunrise
in the bedroom and living room, and a daily "extended day" in the living room
that turns the light on before dusk at a cool 6500 K, shifts it to a warm
2700 K through the evening, dims it and switches it off. The living room
scenes follow the actual sunrise and sunset for the location, so they adapt
to the season on their own. It runs every day at home - no cloud, no network
dependency.

## Tech stack

- Python 3.14 on a Raspberry Pi 4, `asyncio` for scene scheduling
- CC1101 sub-GHz transceiver: register configuration over SPI (`spidev`),
  on-air data bit-banged on a GPIO pin (`RPi.GPIO`)
- `astral` for local sunrise/sunset calculation, `loguru` for logging
- `rtl_433` + an SDR dongle for capturing and measuring the original remotes
- `uv` for dependency management and deployment, cron for scheduling
- pytest with `time-machine` and `pytest-mock`, 100% coverage without
  hardware; ruff; GitHub Actions CI

## Architecture

```mermaid
flowchart LR
    CRON["cron"] -->|weekdays, early morning| SUNRISE["sunrise.py"]
    CRON -->|daily, early afternoon| SUNSET["sunset.py\n(waits for dusk)"]

    SUNRISE --> BED["bedroom_sunrise"]
    SUNRISE --> LRS["living_room_sunrise\n(skipped in daylight)"]
    SUNSET --> LRE["living_room_sunset"]

    BED --> BR["BrightnessRemote"]
    LRS --> CT["ColorTempRemote"]
    LRE --> CT

    BR -->|Frame → pulses| RADIO["CC1101\n(context manager)"]
    CT -->|Frame → pulses| RADIO
    RADIO -->|OOK @ 433 MHz| LIGHTS["LED lights"]

    CLOCK["clock\n(now, sunrise/sunset)"] -.-> BED
    CLOCK -.-> LRS
    CLOCK -.-> LRE
```

## Components

- **`CC1101`** - owns the hardware: opens SPI, resets and configures the
  chip for ASK/OOK on entering the context, idles it and releases the GPIO
  pin on exit (also on error). `transmit(pulses)` plays a list of
  (high, low) microsecond pairs on the data pin.
- **`Frame` / `LedRemote`** - pure protocol encoding: a button value becomes
  a checksummed code, sent as a preamble, two sync pulses and two code blocks
  of pulse-width-encoded bits. Remotes expose the buttons (`on()`, `slider()`,
  brightness steps) and map a domain value - percent or kelvin - onto the
  remotes' shared slider byte range.
- **Scenes** - one module per scene holding its own timing constants and an
  `async run(radio)`. A scene builds its own remote from the shared radio.
- **`clock`** - wall-clock helpers shared by the scenes: `now`, `at`,
  `sleep_until`, and sunrise/sunset for the configured location.
- **Entrypoints** - thin scripts run by cron: open the radio once, run the
  scenes, report failures.

## Key decisions & trade-offs

**Timing measured, not taken from a datasheet.** The remotes' protocol was
reverse-engineered by capturing real button presses with `rtl_433` and
measuring pulse widths, sync lengths and bit periods. Even the carrier is
set about 50 kHz below the measured frequency, to cancel the offset the
CC1101's frequency registers introduce when rounding. The register table
was cross-checked against an existing open-source driver rather than
derived from the datasheet alone.

**One radio, one process.** The CC1101 and its data pin are a single shared
resource: two processes transmitting at once interleave their pulses into
garbage, and one process releasing the pin when it finishes can cut off
the other. The original
setup ran the bedroom and living-room sunrises as two cron jobs starting in
the same minute - exactly that failure mode. Scenes that overlap in time now run
as `asyncio` tasks in one process sharing one radio, and the radio is only
opened once a scene actually has something to send (the sunset entrypoint
waits for dusk before opening it).

**`asyncio`, not threads.** A "1" bit is a 224 µs pulse. With threads, a
second thread waking up mid-frame can hold the GIL for milliseconds and
stretch that pulse into something the receiver rejects - a lock around
`transmit()` doesn't help, because the other thread isn't transmitting, just
running. With `asyncio`, `transmit()` stays synchronous and blocks the event
loop for the ~60 ms of a frame on purpose: nothing can run mid-frame, and
the other scene is delayed by at most one frame, which nobody sees on a
light.

**A minimum interval per receiver, awaited.** Receivers need time between
frames; scenes used to send `on()` and a slider command ~70 ms apart. The
remote enforces a minimum gap since its previous frame, awaiting only the
remainder - so a scene's own pacing is untouched, back-to-back commands are
spaced out, and waiting never blocks the other scene. The gap is per remote,
not per radio: two lights don't interfere with each other.

**No feedback channel, so saturate.** The link is one-way; the software
never knows the light's current brightness. Brightness only has relative
up/down steps, so a scene that needs a known starting point sends more steps
than the full range (12 for a range of 10) and lands on the end stop
regardless of where it started - or of one frame lost on the air.

**Scenes follow the clock, not elapsed time.** The sunset scene's colour
temperature is a function of the time of day. On long summer days the light
turns on late, mid-transition, at the temperature that matches that moment
instead of starting from 6500 K. The morning living-room scene works the
other way round: it turns the light off 40 minutes after sunrise and doesn't
run at all when daylight would arrive before it finishes.

**Tests without hardware.** `RPi.GPIO` refuses to even import off a Pi, so
the test suite replaces the hardware modules with stubs before import,
checks the driver against mocked SPI/GPIO calls, and runs hour-long scenes
instantly on a virtual clock (`time-machine`, with `asyncio.sleep` shifting
the clock). Every refactor of the transmit path was also verified by
comparing the full GPIO/SPI trace before and after.

## Notable bugs & fixes

**The last bit before a sync pulse needs its gap too.** Skipping the gap
after the final bit of a block - it looked redundant, since a sync pulse
follows anyway - silently corrupted every transmission. Each bit now always
gets its full period, whatever follows it.

**Two schedules, one minute, one radio.** Both morning scenes were cron
jobs starting at the same time, each opening and resetting the radio on its
own. The problem surfaced not from a visible failure but while refactoring
the radio into a shared resource and asking who owns it - plausibly because
the scenes re-send the slider position every few seconds, so a corrupted
frame is soon replaced by a good one. Merged into one process as described
above.
