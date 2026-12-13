# Implementation Plan: AutoTemp Rooms

**Branch**: `004-autotemp-rooms` | **Date**: 2026-12-13 | **Spec**: [spec.md](spec.md)

## Summary

A new driver `itho-autotemp-wifi` with one device per module connected to an AutoTemp. The device
shows the read state, the configuration warnings and, per room, the name with temperature,
setpoint and heating power. A maintenance button and a flow action ask the module to read the
configuration again. Nothing is written to the AutoTemp.

## Technical Context

**Language/Version**: JavaScript (CommonJS), Homey SDK v3

**Primary Dependencies**: none new

**Storage**: none; the module caches the room configuration

**Testing**: manual, see [quickstart.md](quickstart.md); tested against the module's simulated AutoTemp (dev firmware), no real AutoTemp available

**Constraints**: firmware 3.4.0 or newer for `/api/v2/autotemp/rooms`; older firmware answers 404 and the device stays at "not read yet"

## Constitution Check

| Principle | Result |
|---|---|
| I. Plain JavaScript, JSDoc, no console | Pass |
| II. Edit compose files only | Pass |
| III. Paired devices keep working | Pass: new driver, no change to existing ids |
| IV. Firmware contract first, HTTP in `lib/` | Pass: `getAutotempRooms()`, `refreshAutotempRooms()` in `lib/nrgwatch-api.js` |
| V. All languages | Pass: 12 locales |
| Docs, changelog, lint, validate | Done |

## Design

1. **Pairing**: discovery or IP, credentials, refresh interval. The module's device info must
   report an AutoTemp (`itho_devtype` contains "AutoTemp"), otherwise the pairing shows
   `pair.not_autotemp`.
2. **Rooms**: `GET /api/v2/autotemp/rooms` every 5 minutes, every 15 s while the state is `none`
   or `reading`. State `none` on the first poll starts a read. Rooms with a letter and a number
   get three capabilities (`measure_temperature.room_<letter>`, `measure_temperature.setpoint_<letter>`,
   `measure_number.power_<letter>`) titled with the room name, or "Room <letter>" without a name.
3. **Values**: the status keys `Room <n> temp`, `Room <n> setp` and `Room <n> power % (%)` from
   `/api/v2/ithostatus` at the refresh interval (default 30 s).
4. **Warnings**: the module's texts joined with "; " in `measure_string.room_warnings`; the trigger
   `autotemp_warnings_changed` fires when the text changes.
5. **Refresh**: `POST /api/v2/autotemp/rooms/refresh`; a 409 (read running) is logged, not shown.

## Open

- Room letters above L and renamed rooms: titles follow the module on every rooms poll.
- A room removed from the unit keeps its capabilities until the device is removed.
