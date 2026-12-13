# NRGWatch for Homey Constitution

## Core Principles

### I. Homey SDK v3, Plain JavaScript
The app MUST be written in CommonJS JavaScript on Homey SDK v3, with `'use strict'` in every file
and JSDoc on public classes, methods and properties. There is no TypeScript compile step; types
are for editor support only. Logging MUST use `this.log` / `this.error`, never `console.log`.

### II. Compose Files Are the Source of Truth
Manifest changes MUST be made in `.homeycompose/` and `drivers/*/driver*.compose.json`. The root
`app.json` is generated and MUST NOT be edited by hand.
Rationale: hand edits are overwritten on the next build.

### III. Existing Paired Devices Keep Working
Driver IDs, capability IDs, flow card IDs and setting keys that have shipped MUST NOT be renamed
or removed without a migration path. New capabilities MUST be added to already paired devices at
runtime, guarded by `hasCapability`.
Rationale: users have flows and devices that depend on these identifiers.

### IV. Firmware Contract First
Communication with the NRG.Watch module MUST follow `docs/02-integration-contract.md` and
`docs/openapi.json`. Features that need a newer firmware version MUST keep working, or fail with a
clear message, on older firmware. HTTP calls belong in `lib/`, not in drivers or devices.

### V. Complete Translations
Every new user-facing string MUST be provided in all languages found in `locales/`.

## Technical Constraints

- The module is reached over the local network only; no cloud dependency.
- Credentials for the module MUST NOT be logged.
- New runtime dependencies MUST be justified in the feature plan.

## Development Workflow

- Feature specs live in `specs/` (Spec Kit); lasting engineering documentation lives in `docs/`.
- A feature that changes behavior, the integration contract or settings MUST update the matching
  file in `docs/` and `docs/CHANGELOG.md` in the same change.
- Architectural choices MUST be recorded as an ADR in `docs/decisions/`.
- Before a change is done: `npm run lint` MUST report no new problems, and
  `homey app validate --level verified` MUST pass.
- There is no automated test suite yet. Behavior changes MUST be checked against the manual
  checklist in `docs/06-test-plan.md`; anything not tested on a device MUST be reported as such.

## Governance

This constitution takes precedence over other guidance in the repository. Amendments are made by
pull request and versioned semantically: MAJOR for removed or redefined principles, MINOR for new
or materially expanded ones, PATCH for wording. Each feature plan and review MUST check
compliance, and any deviation MUST be justified in the plan.

**Version**: 1.0.0 | **Ratified**: 2026-12-13 | **Last Amended**: 2026-12-13
