# Feature Specification: DemandFlow and QualityFlow

**Feature Branch**: `007-demandflow`

**Created**: 2026-12-13

**Status**: Draft

**Input**: User description: "Support the DemandFlow / QualityFlow: a plenum with a valve per room on the suction side of a fan, driven through its remotes"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Control the DemandFlow through its remotes (Priority: P1)

A user with a DemandFlow or QualityFlow wants to set the ventilation (low, high, cook 30/60, timers) from Homey. The unit has no speed setting of its own; it is driven through the remotes configured on the module.

**Why this priority**: Without this the unit cannot be controlled from Homey at all.

**Independent Test**: Pair the module, pick the remote device, set "high" and check the unit's status on the module's page.

**Acceptance Scenarios**:

1. **Given** a module connected to a DemandFlow with a virtual remote, **When** the user adds a device, **Then** a device per configured remote is offered with the presets that remote type knows.
2. **Given** a remote device, **When** the user picks a preset, **Then** the command goes through that remote and the device shows it as the current mode.
3. **Given** a module connected to a CVE, **When** the user tries this device type, **Then** the pairing explains the module is not connected to a DemandFlow.

---

### User Story 2 - See the unit and its zones (Priority: P2)

The user wants the operating status, the plenum CO2 and the exhaust fan, and per room (zone) the CO2, valve position, airflow and humidity.

**Why this priority**: Visibility of the demand driven ventilation per room.

**Independent Test**: Pair and compare the zone values with the module's landing page.

**Acceptance Scenarios**:

1. **Given** firmware with the zones endpoint, **When** the user adds a device, **Then** a device per zone the unit reports values for is offered, named after the room name given on the module or the unit's own zone name.
2. **Given** older firmware, **When** the user adds a device, **Then** the unit device still shows status, plenum CO2 and exhaust fan from the general status, and no zone devices are offered.

### Edge Cases

- A remote removed from the module: its device becomes unavailable with the reason.
- A zone the unit stops reporting keeps its last values and becomes unavailable.
- The remote type lists no presets (old firmware): the DemandFlow set (low, high, timers, cook) is used.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Users MUST be able to add a DemandFlow or QualityFlow module as devices: the unit, each configured remote and each reported zone.
- **FR-002**: Remote devices MUST send presets through their own remote and show the last preset sent.
- **FR-003**: The unit device MUST show operating status, plenum CO2 and exhaust fan.
- **FR-004**: Zone devices MUST show CO2, valve position, airflow and humidity where the unit reports them.
- **FR-005**: On firmware without the zones endpoint the unit device MUST keep working from the general status.
- **FR-006**: All new user-facing texts MUST be available in all app languages.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A preset chosen in Homey is visible on the module's page within one poll interval.
- **SC-002**: Zone values in Homey match the module's landing page for every reported zone.

## Assumptions

- Zones need module firmware 3.4.0-beta3 or newer (`GET /api/v2/demandflow/zones`); remotes work from 3.1.0.
- Technical reference for planning: `/api/v2/vremotes`, `/api/v2/remotes` (send remotes), `/api/v2/vremote`, `/api/v2/rfremote/command`, `/api/v2/demandflow/zones`.
