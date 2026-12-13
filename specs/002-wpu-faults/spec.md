# Feature Specification: Heat Pump Fault Reporting

**Feature Branch**: `002-wpu-faults`

**Created**: 2026-12-13

**Status**: Draft

**Input**: User description: "New firmware 3.4.0 features from the module maker's mail: WPU faults"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Get warned about a heat pump fault (Priority: P1)

A heat pump owner wants a notification with a readable description as soon as the unit reports a fault, and wants to know when it is gone.

**Why this priority**: An unnoticed fault can mean no heating or hot water.

**Independent Test**: Simulate a fault report and check that the flow trigger fires once with the fault code and text.

**Acceptance Scenarios**:

1. **Given** a healthy heat pump, **When** a new fault becomes active, **Then** a trigger fires once with code and description.
2. **Given** an active fault, **When** the next polls report the same fault, **Then** the trigger does not fire again.
3. **Given** an active fault, **When** all faults are cleared, **Then** the device no longer shows a fault and a "fault cleared" trigger fires.

---

### User Story 2 - See the current fault on the device (Priority: P2)

The device shows whether there is a fault and its description.

**Why this priority**: Lets the user check without opening the module's web page.

**Independent Test**: With an active fault, open the device and read the text and alarm state.

**Acceptance Scenarios**:

1. **Given** active faults, **When** the user opens the device, **Then** it shows an alarm and the fault text.
2. **Given** an unknown fault state, **When** the user opens the device, **Then** it shows neither "fault" nor a false "all clear".

### Edge Cases

- Several faults are active at once: each new one triggers; the device text stays readable.
- The app restarts while a fault is active: no repeated trigger for a fault already reported.
- Faults reported earlier but not active now do not raise the alarm.
- The fault data is old (the module has not polled the unit recently): treated as unknown.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The app MUST show for heat pump devices whether a fault is active, ok or unknown.
- **FR-002**: The app MUST show the description of active faults.
- **FR-003**: The app MUST trigger flows once per newly active fault, with code and description.
- **FR-004**: The app MUST trigger flows when the last active fault is cleared.
- **FR-005**: The app MUST offer a condition "a fault is active".
- **FR-006**: Devices on older firmware MUST keep working as today, without the new fault information.
- **FR-007**: Existing error code capability and error trigger MUST keep working.
- **FR-008**: All new user-facing texts MUST be available in all app languages.

### Key Entities

- **Fault**: code, description, active or reported earlier
- **Fault state**: fault, ok or unknown, plus age of the data

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A new fault reaches the user's flow within 2 minutes of the module knowing it.
- **SC-002**: Each fault occurrence produces exactly one notification.
- **SC-003**: No device that has an unknown fault state is shown as healthy.

## Assumptions

- Requires module firmware 3.4.0 or newer and a heat pump unit.
- Fault descriptions are shown as the module delivers them; the app does not translate them.
- Fault settings (priority, retry times) and resetting faults are out of scope; a reset action already exists.
- Technical reference for planning: `GET /api/v2/wpu/faults` (state, fault, active, reported, list_version, age).
