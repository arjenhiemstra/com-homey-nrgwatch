# Feature Specification: RF Standalone Module

**Feature Branch**: `006-rf-standalone`

**Created**: 2026-12-13

**Status**: Draft

**Input**: User description: "Pair a module that has no wired Itho unit and only listens to and controls units over RF"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Pair a module without a wired unit (Priority: P1)

A user has a module with an RF board that is not connected to an Itho unit (RF standalone). The module controls a fan through a send remote and overhears the fan's status. The user wants that fan in Homey without a device that shows an empty I2C status.

**Why this priority**: Today the pairing creates a device for the wired unit first, which on a standalone module never gets a value.

**Independent Test**: Pair a standalone module with one send remote and check that exactly one device appears, controllable, with the fan's status.

**Acceptance Scenarios**:

1. **Given** a standalone module with a send remote, **When** the user adds a device, **Then** one device per send remote is offered and no device for the wired unit.
2. **Given** a paired standalone device, **When** the user sets a fan mode, **Then** the command goes through that send remote.

---

### User Story 2 - See a unit the module only overhears (Priority: P2)

The module tracks RF status of a unit no send remote controls. The user wants its sensors in Homey.

**Why this priority**: Monitoring only setups exist (an HRU next to a heat pump).

**Independent Test**: Pair a standalone module with a tracked RF source and no send remote; the source appears as a read only device.

**Acceptance Scenarios**:

1. **Given** a tracked RF source without a send remote, **When** the user adds a device, **Then** a device for that source is offered and shows its sensors.
2. **Given** such a device, **When** the user sets a fan mode, **Then** the command fails with a message that explains how to make it controllable.

### Edge Cases

- A module with a wired unit keeps today's behaviour: the wired device plus one entry per send remote.
- Firmware without the device info endpoint counts as not standalone.
- A send remote that already covers a source does not get a second, read only entry for that source.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Pairing MUST detect a standalone module from the module's device info.
- **FR-002**: For a standalone module no device for the wired unit MUST be offered.
- **FR-003**: Every tracked RF source without a send remote MUST be offered as a read only device.
- **FR-004**: A command on a read only device MUST fail with a clear message and MUST NOT be sent.
- **FR-005**: Already paired devices MUST keep working unchanged.
- **FR-006**: All new user-facing texts MUST be available in all app languages.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A standalone module pairs without any device that never gets a value.
- **SC-002**: 100% of commands on a read only device end with the explanation, none reach the module.

## Assumptions

- Device info reports `itho_rf_standalone` (firmware 3.0.0 or newer); a device type the firmware cannot read ("Generic Itho device") is treated the same.
- The WTW driver is used for standalone modules; its RF entries are not tied to a unit type.
