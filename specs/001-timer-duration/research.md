# Research: Timer With Custom Duration

Source: firmware `develop` branch (3.4.0) and the `.ai/repo-ithowifi` submodule (3.3.1), read on 2026-12-13.

## Command to send

- **Decision**: `command: "timer"` with `duration` (minutes).
- **Rationale**: 3.4.0 accepts it on all three paths (direct, virtual remote, RF remote). It has no
  preset fallback, so the duration is used or the call fails.
- **Alternatives**: `timer1` + `duration` (older firmware silently uses the preset); `timer: N`
  body field (direct PWM2I2C path only).

## Support detection

- **Decision**: check `installed_version` from `GET /api/v2/ota` on every timer action.
- **Rationale**: on 3.3.x a virtual remote answers success for an unknown command and does
  nothing, so the reply cannot be trusted. Reading per action stays correct after a module update.
- **Alternatives**: trust the reply (fails silently); cache the hourly firmware info (stale for up
  to an hour after an update).

## Behaviour per control path (3.4.0)

| Path | Used by | Limit | Refusals |
|---|---|---|---|
| `/api/v2/command` | CVE without virtual remote | needs PWM2I2C on CVE or HRU200 | reason returned |
| `/api/v2/vremote` | CVE or WTW with virtual remote | 1-255 | reason returned |
| `/api/v2/rfremote/command` | WTW with RF remote | 1-255 | remote types without a minutes value are refused |

## Remaining time (user story 2)

- **Decision**: no new capability; CVE keeps showing `measure_number.timer_remaining` from the
  existing poll.
- **Rationale**: the value depends on what the unit reports. Whether remote timers fill it must be
  checked on hardware.
- **Alternatives**: counting down in the app (can differ from the unit, lost on restart).

## Open

No unresolved clarifications. Not verifiable without hardware: actual timer run and remaining time.
