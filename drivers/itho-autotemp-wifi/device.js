'use strict';

const Homey = require('homey');
const NRGWatchApi = require('../../lib/nrgwatch-api');

/** Number of consecutive poll failures before marking device unavailable */
const FAILURE_THRESHOLD = 3;
/** Room configuration poll: the module serves its last read, a change needs a service visit */
const ROOMS_INTERVAL_MS = 5 * 60 * 1000;
/** Faster while the module is still reading the configuration from the unit */
const ROOMS_READING_INTERVAL_MS = 15 * 1000;

/** Status keys per room, {n} is the room number: capability suffix, locale key, options */
const ROOM_VALUES = [
  { key: 'Room {n} temp', cap: 'measure_temperature.room_{l}', title: 'autotemp.temperature' },
  { key: 'Room {n} setp', cap: 'measure_temperature.setpoint_{l}', title: 'autotemp.setpoint' },
  {
    key: 'Room {n} power % (%)', cap: 'measure_number.power_{l}', title: 'autotemp.power', units: '%',
  },
];

/**
 * An Itho AutoTemp zone controller: the rooms the module read from the unit, with
 * the room values from the status, the read state and the configuration warnings.
 * Read only: nothing is written to the AutoTemp.
 */
module.exports = class IthoAutotempWifi extends Homey.Device {

  _configureApi(settings, host = settings.host) {
    this.api.setSettings(host, settings.username, settings.password, settings.isAuthenticated, false, 0, true);
  }

  /**
   * onInit is called when the device is initialized.
   */
  async onInit() {
    this.api = new NRGWatchApi();
    this.api.setHomeyObject(this.homey);
    this.settings = this.getSettings();
    this._configureApi(this.settings);

    this._failureCount = 0;
    this._wasUnavailable = false;
    this._refreshRequested = false;
    /** @type {Array<Object>} rooms of the last successful read ({letter, n, name, valves}) */
    this._rooms = [];

    this._triggerDeviceOffline = this.homey.flow.getDeviceTriggerCard('autotemp_device_offline');
    this._triggerDeviceOnline = this.homey.flow.getDeviceTriggerCard('autotemp_device_online');
    this._triggerWarningsChanged = this.homey.flow.getDeviceTriggerCard('autotemp_warnings_changed');

    this.homey.flow.getActionCard('autotemp_refresh_rooms')
      .registerRunListener(async () => {
        await this.refreshRooms();
        return true;
      });

    this.registerCapabilityListener('button.refresh_rooms', async () => {
      await this.refreshRooms();
    });

    for (const cap of ['measure_string.rooms_state', 'measure_number.room_count', 'measure_string.room_warnings',
      'measure_string.firmware_version', 'button.refresh_rooms']) {
      if (!this.hasCapability(cap)) await this.addCapability(cap);
    }

    await this.updateRooms().catch((err) => this.log('Initial rooms poll failed:', err.message));
    await this.updateStatus().catch((err) => this.log('Initial status poll failed:', err.message));

    this.pollingInterval = this.homey.setInterval(() => {
      this.updateStatus().catch((err) => this.log('Poll error:', err.message));
    }, (this.settings.refreshInterval ?? 30) * 1000);
    this._scheduleRooms(this._roomsReading ? ROOMS_READING_INTERVAL_MS : ROOMS_INTERVAL_MS);

    this._updateFirmwareInfo().catch(this.error);
    this.otaPollingInterval = this.homey.setInterval(() => {
      this._updateFirmwareInfo().catch(this.error);
    }, 60 * 60 * 1000);

    this.log('IthoAutotempWifi has been initialized');
  }

  _scheduleRooms(ms) {
    if (this.roomsTimeout) this.homey.clearTimeout(this.roomsTimeout);
    this.roomsTimeout = this.homey.setTimeout(() => {
      this.updateRooms()
        .catch((err) => this.log('Rooms poll error:', err.message))
        .then(() => this._scheduleRooms(this._roomsReading ? ROOMS_READING_INTERVAL_MS : ROOMS_INTERVAL_MS))
        .catch(this.error);
    }, ms);
  }

  /**
   * Asks the module to read the room configuration from the unit again.
   * A read that is already running is not an error.
   */
  async refreshRooms() {
    try {
      await this.api.refreshAutotempRooms();
    } catch (error) {
      this.log('Rooms refresh not started:', error.message);
    }
    this._roomsReading = true;
    this._scheduleRooms(ROOMS_READING_INTERVAL_MS);
  }

  /**
   * Reads the room configuration: state, warnings and the rooms. Starts a read on the
   * module when it never read the unit. Room capabilities are created from the result.
   */
  async updateRooms() {
    const data = await this.api.getAutotempRooms();
    let state = data.state || 'unknown';
    if (state === 'none' && !this._refreshRequested) {
      this._refreshRequested = true;
      await this.refreshRooms();
      state = 'reading';
    }
    this._roomsReading = state === 'none' || state === 'reading';

    await this.setCapabilityValue('measure_string.rooms_state', this.homey.__(`autotemp.state_${state}`) || state).catch(this.error);

    const warnings = Array.isArray(data.warnings) ? data.warnings.map(String) : [];
    const text = warnings.length ? warnings.join('; ') : this.homey.__('autotemp.no_warnings');
    const prev = this.getCapabilityValue('measure_string.room_warnings');
    await this.setCapabilityValue('measure_string.room_warnings', text).catch(this.error);
    if (prev != null && prev !== text) {
      await this._triggerWarningsChanged.trigger(this, { warnings: text, count: warnings.length }).catch(this.error);
    }

    if (state !== 'ok' && state !== 'partial') return;

    this._rooms = (data.rooms || []).filter((r) => r && r.letter && r.n);
    await this.setCapabilityValue('measure_number.room_count', this._rooms.length).catch(this.error);
    for (const room of this._rooms) {
      const name = room.name || `${this.homey.__('autotemp.room')} ${room.letter}`;
      for (const value of ROOM_VALUES) {
        const cap = value.cap.replace('{l}', String(room.letter).toLowerCase());
        if (!this.hasCapability(cap)) {
          await this.addCapability(cap);
          this.log('Added capability', cap);
        }
        const options = { title: `${name} ${this.homey.__(value.title)}` };
        if (value.units) options.units = value.units;
        await this.setCapabilityOptions(cap, options).catch(this.error);
      }
    }
  }

  /**
   * Writes the room values (temperature, setpoint, heating power) from the unit status.
   */
  async updateStatus() {
    try {
      const status = await this.api.getStatus();

      if (this._wasUnavailable) {
        this._wasUnavailable = false;
        await this.setAvailable();
        await this._triggerDeviceOnline.trigger(this).catch(this.error);
        this.log('IthoAutotempWifi is back online');
      }
      this._failureCount = 0;

      for (const room of this._rooms) {
        for (const value of ROOM_VALUES) {
          const cap = value.cap.replace('{l}', String(room.letter).toLowerCase());
          if (!this.hasCapability(cap)) continue;
          const raw = status[value.key.replace('{n}', String(room.n))];
          const number = Number(raw);
          if (raw == null || raw === 'not available' || !Number.isFinite(number)) continue;
          await this.setCapabilityValue(cap, number).catch(this.error);
        }
      }
    } catch (error) {
      this._failureCount += 1;
      this.log(`Poll failed (${this._failureCount}/${FAILURE_THRESHOLD}):`, error.message);

      if (this._failureCount >= FAILURE_THRESHOLD && !this._wasUnavailable) {
        this._wasUnavailable = true;
        await this.setUnavailable(this.homey.__('errors.device_unreachable') || error.message);
        await this._triggerDeviceOffline.trigger(this).catch(this.error);
        this.log('IthoAutotempWifi marked as unavailable');
      }
    }
  }

  /**
   * Fetches firmware info and updates the firmware_version capability.
   * @private
   */
  async _updateFirmwareInfo() {
    try {
      const ota = await this.api.getOtaInfo();
      if (ota?.installed_version) {
        await this.setCapabilityValue('measure_string.firmware_version', ota.installed_version).catch(() => {});
      }
    } catch (err) {
      this.log('Firmware info poll failed:', err.message);
    }
  }

  async onSettings({ newSettings }) {
    this.settings = newSettings;
    this._configureApi(newSettings);
    this._failureCount = 0;
    this._wasUnavailable = false;
    await this.setAvailable();

    this.homey.clearInterval(this.pollingInterval);
    this.pollingInterval = this.homey.setInterval(() => {
      this.updateStatus().catch((err) => this.log('Poll error:', err.message));
    }, (newSettings.refreshInterval ?? 30) * 1000);
    await this.updateRooms().catch((err) => this.log('Rooms poll after settings change failed:', err.message));
    await this.updateStatus().catch((err) => this.log('Poll after settings change failed:', err.message));
  }

  async onDeleted() {
    this.homey.clearInterval(this.pollingInterval);
    this.homey.clearInterval(this.otaPollingInterval);
    if (this.roomsTimeout) this.homey.clearTimeout(this.roomsTimeout);
    this.log('IthoAutotempWifi has been deleted');
  }

  onDiscoveryResult(discoveryResult) {
    return discoveryResult.id === this.getData().id;
  }

  async onDiscoveryAvailable(discoveryResult) {
    // First discovery: no action needed
  }

  onDiscoveryAddressChanged(discoveryResult) {
    const settings = this.getSettings();
    this.setSettings({ host: discoveryResult.address }).catch(this.error);
    this._configureApi(settings, discoveryResult.address);
  }

  onDiscoveryLastSeenChanged(discoveryResult) {
    // Nothing to do
  }
};
