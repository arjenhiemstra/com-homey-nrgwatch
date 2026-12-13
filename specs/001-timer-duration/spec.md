# Feature Specification: Timer With Custom Duration

**Feature Branch**: `001-timer-duration`

**Created**: 2026-12-13

**Status**: Draft

**Input**: User description: "New firmware 3.4.0 features from the module maker's mail: timer with duration"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Ventilate for a chosen number of minutes (Priority: P1)

A user wants a flow such as "when the shower turns on, run the ventilation timer for 25 minutes", without changing the timer settings on the unit.

**Why this priority**: Core value of the feature. Fixed timer 1/2/3 durations rarely match the situation.

**Independent Test**: Add the flow action to a test flow with 25 minutes and check that the unit runs high and falls back after about 25 minutes.

**Acceptance Scenarios**:

1. **Given** a paired ventilation device on supported firmware, **When** a flow runs the timer action with 25 minutes, **Then** the unit starts its timer for 25 minutes.
2. **Given** a running timer, **When** the action runs again with another duration, **Then** the new duration replaces the old one.
3. **Given** a module on older firmware, **When** the action runs, **Then** the flow fails with a message naming the minimum firmware, and no command is sent.

---

### User Story 2 - See how long the timer still runs (Priority: P2)

After starting a timer the user sees the remaining minutes on the device.

**Why this priority**: Feedback that the action worked. The CVE device already shows remaining time where the unit reports it.

**Independent Test**: Start a 10 minute timer and check the remaining time counts down.

**Acceptance Scenarios**:

1. **Given** a unit that reports remaining timer time, **When** a timer of 10 minutes starts, **Then** the device shows about 10 minutes within one poll interval.

### Edge Cases

- A duration below 1, above 255 or not a whole number is rejected before anything is sent.
- The device is set up to use a virtual or RF remote: the timer goes through that same remote.
- The configured RF remote has no timer function: the flow fails with the module's reason.
- A heat pump device does not get this action.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Users MUST be able to start a ventilation timer with a duration of 1 to 255 whole minutes from a flow.
- **FR-002**: The action MUST be available for CVE and WTW devices and MUST use the same control path (direct, virtual remote or RF remote) as the device's other fan commands.
- **FR-003**: Existing timer 1/2/3 fan modes and flow cards MUST behave as before.
- **FR-004**: On firmware without duration support the action MUST fail with a clear message and MUST NOT silently start a timer with another duration.
- **FR-005**: A rejection by the module MUST show the module's reason to the user.
- **FR-006**: All new user-facing texts MUST be available in all app languages.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A user can set up a 25 minute ventilation flow in under 2 minutes without visiting the module's web page.
- **SC-002**: In 100% of attempts on unsupported firmware the user gets an explanation and the unit keeps its current state.
- **SC-003**: The timer ends within 1 minute of the chosen duration.

## Assumptions

- Requires module firmware 3.4.0 or newer (currently beta).
- A plain "timer for N minutes" action is enough; no new device buttons in this version.
- Older firmware may ignore an unknown duration, so support is checked by firmware version rather than by the reply.
- Technical reference for planning: `duration` on `/api/v2/command`, `/api/v2/vremote` and `/api/v2/rfremote/command`, command `timer`.
