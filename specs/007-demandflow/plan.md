# Implementation Plan: DemandFlow and QualityFlow

**Branch**: `007-demandflow` | **Date**: 2026-12-13 | **Spec**: [spec.md](spec.md)

## Summary

A new driver `itho-demandflow-wifi` (class fan). Pairing offers the unit, one device per
configured remote (virtual remotes and RF send remotes) and one device per zone the unit reports
values for. One device class serves the three roles, chosen by `store.role`.

## Technical Context

**Language/Version**: JavaScript (CommonJS), Homey SDK v3 | **Dependencies**: none new | **Storage**: none

**Testing**: manual, see [quickstart.md](quickstart.md); tested against the module's simulated DemandFlow (dev firmware)

## Constitution Check

| Principle | Result |
|---|---|
| I. Plain JavaScript, JSDoc, no console | Pass |
| II. Edit compose files only | Pass |
| III. Paired devices keep working | Pass: new driver, no change to existing ids |
| IV. Firmware contract first, HTTP in `lib/` | Pass: `isDemandFlow()`, `getVirtualRemotes()`, `sendRemoteCommand()`, `getDemandFlowZones()` |
| V. All languages | Pass |

## Design

1. **Roles**: `unit` (status text, plenum CO2, exhaust fan, firmware), `remote` (`fan_mode`, last
   command; `store.remoteKind` vr or rf and `store.remoteIndex`), `zone` (CO2, valve position,
   airflow, humidity; `store.zone`). `onInit` trims the capabilities to the role.
2. **Presets**: the firmware's `presets` field of the remote, mapped to the mode definitions of
   `lib/virtual-remote-modus.js`; fallback low, high, timer1-3, cook30, cook60.
3. **Unit status**: `GET /api/v2/demandflow/zones` (status_text, setting_text, fault_text,
   plenum_co2, exhaust_fan). A 404 switches the device to the status keys `Operating status`,
   `CO2 plenum (ppm)` and `exhaust fan (%)` until the next settings change.
4. **Flow**: `df_set_fan_mode` (autocomplete from the device's presets), `df_fan_mode_changed`,
   `df_device_offline`, `df_device_online`.
