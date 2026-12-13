# Feature Specification: Temporary Outside Temperature

**Feature Branch**: `005-temporary-outside-temp`

**Created**: 2026-12-13

**Status**: Draft

**Input**: User description: "New firmware 3.4.0 features from the module maker's mail: temporary outside temperature"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Override the outside temperature for a while (Priority: P1)

A heat pump owner wants to give the unit another outside temperature for a limited time, for example a forecast value, after which the normal value applies again by itself.

**Why this priority**: The only new behaviour; the unit handles the expiry, so it keeps working if Homey is off.

**Independent Test**: Set base 8.5 and temporary 3.0 for 30 minutes; check the unit uses 3.0 and returns to 8.5 afterwards.

**Acceptance Scenarios**:

1. **Given** a supported heat pump, **When** a flow sets base and temporary temperature for 30 minutes, **Then** the unit uses the temporary value for 30 minutes and then the base value.
2. **Given** an active override, **When** the existing "set outside temperature" action runs, **Then** the behaviour matches what the module does for that call, and this is documented for the user.
3. **Given** older firmware, **When** the new action runs, **Then** it fails with a clear message and nothing is sent.

### Edge Cases

- A temperature outside -100 to 100 or a duration below 1 minute is rejected.
- Decimal temperatures are passed on unrounded.
- The settings API is disabled on the module: the user sees the module's reason.
- The module has no correct clock: the expiry time may be wrong; the user documentation mentions this.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Users MUST be able to set, from a flow, a base temperature, a temporary temperature and a duration in minutes.
- **FR-002**: The override MUST expire on the unit without further action from Homey.
- **FR-003**: The existing outside temperature action MUST keep its card and behaviour, and MUST accept decimals where the firmware does.
- **FR-004**: On unsupported firmware the new action MUST fail with a clear message.
- **FR-005**: All new user-facing texts MUST be available in all app languages.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A temporary override ends within 1 minute of the chosen duration, also when Homey is offline.
- **SC-002**: Decimal values arrive with a precision of 0.1 degrees.

## Assumptions

- Requires module firmware 3.4.0-beta2 or newer and the settings API enabled.
- The user chooses a duration; the app converts it to the end time the module needs.
- Technical reference for planning: `POST /api/v2/wpu/outside_temp` with `temp`, `temporary_temp`, `valid_until`.
