# parrot-ha

## Overview

Presence sensing, lighting and heating at home, built around Home Assistant.
It is the successor of [parrot](../parrot/ARCHITECTURE.md), a Python service
that cloned two 433 MHz LED remotes on a Raspberry Pi. The service is gone:
each lamp now has its own ESP32 board that senses presence, sends the
remote's frames and appears in Home Assistant as an ordinary light.

The repo holds everything that differs from an off-the-shelf setup: two
ESPHome components in C++, a Home Assistant integration for a Bluetooth
ceiling lamp, heating automation that survives an unreliable gateway, and
printable enclosures for the boards.

## Tech stack

- ESPHome on ESP32-C6 (ESP-IDF), custom components in C++ with Python code
  generation
- LD2410C 24 GHz presence radar, CC1101 433 MHz transceiver, TEMT6000 light
  sensor
- Home Assistant OS; a custom integration in Python 3.14 with `bleak`
  (Bluetooth) and `cryptography`; scripts and a blueprint in YAML
- GoogleTest on the host for the C++, pytest for the integration (98%
  coverage), a full firmware compile in GitHub Actions CI
- Enclosures as parametric models in JavaScript (`manifold-3d`, three.js):
  web pages with editable dimensions and STL download

## Architecture

```mermaid
flowchart TB
    subgraph board["presence board (ESP32-C6, one per lamp)"]
        RADAR["LD2410C radar"]
        REMOTE["led_remote<br/>(assumed state, frame queue)"]
        FLICKER["flicker<br/>(light sensor)"]
        FLICKER -->|shifts the colour temperature| REMOTE
    end

    HA["Home Assistant<br/>(scenes, automations)"]
    RADAR -->|presence| HA
    HA <-->|ESPHome native API| REMOTE
    REMOTE -->|"CC1101, OOK @ 433 MHz"| LAMPS["LED lamps"]
    LAMPS -.->|light| FLICKER

    HA <--> CASAMBI["parrot_casambi<br/>(integration)"]
    CASAMBI <-->|encrypted Bluetooth| CEILING["Casambi ceiling lamp"]

    HA <-->|RPC, retried| GATEWAY["gateway"]
    GATEWAY <-->|Bluetooth| TRV["radiator valves<br/>(own schedule)"]
```

## Components

- **`led_remote`** - an ESPHome light platform for lamps that only have a
  433 MHz remote. It keeps each lamp's assumed state, works out which button
  frames lead to the requested one and sends them one at a time.
- **`flicker`** - an ESPHome sensor platform that measures a lamp's light
  level and its visible flicker from a phototransistor.
- **`parrot_casambi`** - a Home Assistant integration for one Casambi lamp:
  key exchange, encryption, commands and state over Bluetooth, with a
  connection that is retried for good.
- **Heating blueprint** - one automation per room. It writes the day and
  night temperatures to the radiator valves as their own schedule and
  handles airing.
- **Enclosures** - a board frame, its cover, a stand and a curtain-rail
  clamp, each a script that computes the geometry.

## Key decisions & trade-offs

**Real devices instead of software posing as them.** parrot was tested and ran
every day, but it was a program pretending to be two lamps: a service next to
Home Assistant, with a message broker between them and a radio wired to the
Raspberry Pi. Now there is a Pi with Home Assistant and there are physical
devices, nothing in between. ESPHome provides the connection, updates over
Wi-Fi, state restore and a light entity, so what had to be written shrank to
the part that is actually unusual: the lamps' protocol and their assumed
state. The price is one feature so far: parrot also listened to the real
remotes, while the boards have the receiver wired but don't decode it yet.

**The old implementation as the reference.** Porting a pulse protocol from
Python to C++ is easy to get almost right. Before parrot was archived, its
own code generated the expected frames, timings and slider values, and the
C++ unit tests compare against those. That also pinned down details such as
rounding: Python rounds halves to even, C++'s `std::lround` doesn't, and the
two picked different brightness levels at some percentages.

**Hardware-free code kept apart.** Encoding frames, tracking a lamp's state
and the flicker maths include no ESPHome headers, so they run as ordinary
unit tests on a laptop. The thin layer that touches ESPHome is covered by
compiling a real firmware in CI.

**Only the latest target matters.** The lamps' receivers need half a second
between frames, while a dragged slider produces changes much faster. A
change is therefore computed only once the queue is empty: whatever was
requested in the meantime collapses into the latest target.

**Flicker measured, not avoided by a list.** One lamp's dimmer flickers
visibly at some combinations of brightness and colour temperature. parrot
had a list of safe colour temperatures, checked by eye. The board looks at
the lamp instead: it samples the light at 80 kHz, filters out everything
above 40 Hz - the dimmer's own pulsing, which an eye doesn't see - and takes
what remains relative to the light level. When that crosses a threshold, it
shifts the colour temperature slightly, a limited number of times per
setting. This runs on the board, not in Home Assistant, because the board
knows when a change in light was its own doing.

**A small integration instead of a general one.** The community integration
for Casambi supports whole networks of devices, but after a lost connection
it could wait forever for a key exchange while holding its reconnect lock,
and only restarting Home Assistant helped. The replacement supports a single
dimmable lamp. Every step has a timeout, one loop owns the connection, and
any failure ends in closing the session and trying again. After a power cut
the lamp came back on its own in about 30 seconds.

**Nothing on the clock depends on the gateway.** The radiator valves talk to
Home Assistant through a gateway that now and then loses one of them, while
still showing its last reading. So the schedule lives on the valves, and
airing is a temporary override that a valve ends by itself. Home Assistant
only writes and verifies the schedule. A lost valve is recognised by the age
of its last report rather than by its temperature, since a steady room looks
the same as a dead link; the gateway is then restarted, at most once an hour.

## Notable bugs & fixes

**The flicker sensor that measured the wrong thing.** The first version took
bursts of ADC readings and compared their minimum and maximum. The result was
larger without visible flicker than with it: each burst covered only a pulse
or two of the dimmer, so it measured the dimming itself. Continuous sampling
with a proper low-pass filter replaced it.

**Sampling stopped a minute after every boot.** Continuous sampling runs from
an interrupt, and the first write to flash memory, about a minute in, stopped
it for good. The handler had to be placed in RAM, where it keeps working
while flash is busy.

**A dragged slider lost its last position.** At first every change was
queued. A drag overflowed the queue, and among the dropped frames was the one
that mattered most, the final target. Computing changes only when the queue
is empty fixed it and made the queue's size fixed as well.

**Two connections fighting over one lamp.** Renaming the lamp in Home
Assistant removes its entity and adds it again. The Bluetooth connection was
started by the entity, so a rename left two of them, each breaking the
other. The connection now belongs to the integration's config entry, which
outlives its entities.
