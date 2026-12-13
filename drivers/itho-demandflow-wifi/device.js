'use strict';

const Homey = require('homey');
const NRGWatchApi = require('../../lib/nrgwatch-api');
const VirtualRemoteModus = require('../../lib/virtual-remote-modus');

/** Number of consecutive poll failures before marking device unavailable */
const FAILURE_THRESHOLD = 3;

/** Capabilities per device role; the compose list is the union, onInit trims it */
const ROLE_CAPABILITIES = {
  unit: ['measure_string.df_status', 'measure_co2', 'measure_number.exhaust_fan', 'measure_string.firmware_version'],
  remote: ['fan_mode', 'measure_string.last_command'],
  zone: ['measure_co2', 'measure_number.valve_position', 'measure_number.airflow', 'measure_humidity'],
};

/** Presets a DemandFlow remote can send when the firmware does not list them */
const FALLBACK_PRESETS = ['low', 'high', 'timer1', 'timer2', 'timer3', 'cook30', 'cook60'];

/** Preset id -> mode definition with titles in all languages */
const MODES = {
  away: VirtualRemoteModus.AWAY,
  low: VirtualRemoteModus.LOW,
  medium: VirtualRemoteModus.MEDIUM,
  high: VirtualRemoteModus.HIGH,
  auto: VirtualRemoteModus.AUTO,
  autonight: VirtualRemoteModus.AUTONIGHT,
  timer1: VirtualRemoteModus.TIMER1,
  timer2: VirtualRemoteModus.TIMER2,
  timer3: VirtualRemoteModus.TIMER3,
  cook30: VirtualRemoteModus.COOK30,
  cook60: VirtualRemoteModus.COOK60,
};

/** Zone value -> capability */
const ZONE_VALUES = [
  { key: 'co2', cap: 'measure_co2' },
  { key: 'valve', cap: 'measure_number.valve_position' },
  { key: 'flow', cap: 'measure_number.airflow' },
  { key: 'rh', cap: 'measure_humidity' },
];

/**
 * One DemandFlow / QualityFlow device: the unit, a remote (fan control) or a zone, chosen by
 * `store.role` at pairing. The unit is driven through its remotes, so the fan control lives
 * on the remote devices.
 */
module.exports = class IthoDemandFlowWifi extends Homey.Device {

  _configureApi(settings, host = settings.host) {
    this.api.setSettings(host, settings.username, settings.password, settings.isAuthenticated, false, 0, true);
  }

  get role() {
    return this.getStoreValue('role') || 'unit';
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
    this._zonesSupported = true;

    this._triggerDeviceOffline = this.homey.flow.getDeviceTriggerCard('df_device_offline');
    this._triggerDeviceOnline = this.homey.flow.getDeviceTriggerCard('df_device_online');
    this._triggerFanModeChanged = this.homey.flow.getDeviceTriggerCard('df_fan_mode_changed');

    this.homey.flow.getActionCard('df_set_fan_mode')
      .registerRunListener(async (args) => {
        const mode = args.mode.id || args.mode;
        await args.device.setFanMode(mode);
        return true;
      })
      .registerArgumentAutocompleteListener('mode', async (query, args) => {
        const options = args.device.getCapabilityOptions('fan_mode');
        const lang = this.homey.i18n.getLanguage();
        return (options.values || [])
          .filter((v) => (v.title?.[lang] || v.title?.en || v.id).toLowerCase().includes(query.toLowerCase()))
          .map((v) => ({ id: v.id, name: v.title?.[lang] || v.title?.en || v.id }));
      });

    await this._applyRoleCapabilities();

    if (this.role === 'remote') {
      this.registerCapabilityListener('fan_mode', async (value) => {
        await this.setFanMode(value);
      });
    }

    await this.updateStatus().catch((err) => this.log('Initial poll failed (device may be offline):', err.message));

    this.pollingInterval = this.homey.setInterval(() => {
      this.updateStatus().catch((err) => this.log('Poll error:', err.message));
    }, (this.settings.refreshInterval ?? 30) * 1000);

    if (this.role === 'unit') {
      this._updateFirmwareInfo().catch(this.error);
      this.otaPollingInterval = this.homey.setInterval(() => {
        this._updateFirmwareInfo().catch(this.error);
      }, 60 * 60 * 1000);
    }

    this.log(`IthoDemandFlowWifi (${this.role}) has been initialized`);
  }

  /** Keeps only the capabilities of this device's role. */
  async _applyRoleCapabilities() {
    const wanted = ROLE_CAPABILITIES[this.role] || [];
    for (const cap of this.getCapabilities()) {
      if (!wanted.includes(cap)) {
        await this.removeCapability(cap);
        this.log('Removed capability', cap);
      }
    }
    for (const cap of wanted) {
      if (!this.hasCapability(cap)) {
        await this.addCapability(cap);
        this.log('Added capability', cap);
      }
    }
  }

  /**
   * Sends a preset through this device's remote.
   * @param {string} mode - Preset id (low, high, cook30, ...)
   */
  async setFanMode(mode) {
    if (this.role !== 'remote') {
      throw new Error(this.homey.__('demandflow.not_a_remote'));
    }
    await this.api.sendRemoteCommand(this.getStoreValue('remoteKind'), this.getStoreValue('remoteIndex'), mode);
    await this.setCapabilityValue('fan_mode', mode).catch(this.error);
  }

  /**
   * Sets the fan_mode options from the presets the firmware lists for the remote type.
   * @param {Object} remote - Remote from /api/v2/remotes or /api/v2/vremotes
   */
  async _setFanModeOptions(remote) {
    const listed = typeof remote?.presets === 'string' ? remote.presets.split(',').map((p) => p.trim()) : [];
    const ids = (listed.length ? listed : FALLBACK_PRESETS).filter((id) => MODES[id]);
    const options = this.getCapabilityOptions('fan_mode');
    const current = (options.values || []).map((v) => v.id).join(',');
    if (current === ids.join(',')) return;
    options.values = ids.map((id) => MODES[id]);
    await this.setCapabilityOptions('fan_mode', options);
  }

  async updateStatus() {
    try {
      if (this.role === 'remote') {
        await this._updateRemote();
      } else if (this.role === 'zone') {
        await this._updateZone();
      } else {
        await this._updateUnit();
      }

      if (this._wasUnavailable) {
        this._wasUnavailable = false;
        await this.setAvailable();
        await this._triggerDeviceOnline.trigger(this).catch(this.error);
        this.log('IthoDemandFlowWifi is back online');
      }
      this._failureCount = 0;
    } catch (error) {
      this._failureCount += 1;
      this.log(`Poll failed (${this._failureCount}/${FAILURE_THRESHOLD}):`, error.message);

      if (this._failureCount >= FAILURE_THRESHOLD && !this._wasUnavailable) {
        this._wasUnavailable = true;
        await this.setUnavailable(this.homey.__('errors.device_unreachable') || error.message);
        await this._triggerDeviceOffline.trigger(this).catch(this.error);
        this.log('IthoDemandFlowWifi marked as unavailable');
      }
    }
  }

  /** Remote device: presets and the last command sent through the remote. */
  async _updateRemote() {
    const kind = this.getStoreValue('remoteKind');
    const index = Number(this.getStoreValue('remoteIndex'));
    const list = kind === 'vr' ? await this.api.getVirtualRemotes() : await this.api.getRemotes();
    const remote = list.find((r) => Number(r.index) === index);
    if (!remote) {
      throw new Error(`Remote ${kind} ${index} is no longer configured on the module`);
    }
    await this._setFanModeOptions(remote);

    const last = remote.last_cmd;
    if (last) {
      await this.setCapabilityValue('measure_string.last_command', String(last)).catch(this.error);
      const allowed = (this.getCapabilityOptions('fan_mode').values || []).map((v) => v.id);
      const prev = this.getCapabilityValue('fan_mode');
      if (allowed.includes(last) && last !== prev) {
        await this.setCapabilityValue('fan_mode', last).catch(this.error);
        await this._triggerFanModeChanged.trigger(this, { mode: last }).catch(this.error);
      }
    }
  }

  /** Zone device: values of this zone from the zones endpoint. */
  async _updateZone() {
    const zones = await this.api.getDemandFlowZones();
    const zone = (zones.zones || []).find((z) => Number(z.zone) === Number(this.getStoreValue('zone')));
    if (!zone) {
      throw new Error(`Zone ${this.getStoreValue('zone')} is not reported by the unit`);
    }
    for (const value of ZONE_VALUES) {
      const number = Number(zone[value.key]);
      if (zone[value.key] == null || !Number.isFinite(number)) continue;
      if (this.hasCapability(value.cap)) await this.setCapabilityValue(value.cap, number).catch(this.error);
    }
  }

  /** Unit device: operating status, plenum CO2 and exhaust fan. */
  async _updateUnit() {
    if (this._zonesSupported) {
      try {
        const zones = await this.api.getDemandFlowZones();
        let text = null;
        if (zones.status_text != null) text = String(zones.status_text);
        else if (zones.status != null) text = String(zones.status);
        if (text != null) {
          const extra = [];
          if (zones.setting_text != null) extra.push(String(zones.setting_text));
          if (zones.fault_text != null && zones.fault_text !== 'none') extra.push(`${this.homey.__('demandflow.fault')}: ${zones.fault_text}`);
          await this.setCapabilityValue('measure_string.df_status', extra.length ? `${text} (${extra.join(', ')})` : text).catch(this.error);
        }
        if (Number.isFinite(Number(zones.plenum_co2)) && zones.plenum_co2 != null) {
          await this.setCapabilityValue('measure_co2', Number(zones.plenum_co2)).catch(this.error);
        }
        if (Number.isFinite(Number(zones.exhaust_fan)) && zones.exhaust_fan != null) {
          await this.setCapabilityValue('measure_number.exhaust_fan', Number(zones.exhaust_fan)).catch(this.error);
        }
        return;
      } catch (error) {
        if (!/404|not found/i.test(error.message)) throw error;
        // firmware before 3.4.0-beta3: fall back to the status keys
        this._zonesSupported = false;
        this.log('Zones endpoint not available, using the status keys');
      }
    }
    const status = await this.api.getStatus();
    const first = (keys) => keys.map((k) => status[k]).find((v) => v != null && v !== 'not available');
    const co2 = Number(first(['CO2 plenum (ppm)', 'co2-plenum_ppm']));
    if (Number.isFinite(co2)) await this.setCapabilityValue('measure_co2', co2).catch(this.error);
    const fan = Number(first(['exhaust fan (%)', 'exhaust-fan_perc']));
    if (Number.isFinite(fan)) await this.setCapabilityValue('measure_number.exhaust_fan', fan).catch(this.error);
    const st = first(['Operating status', 'operating-status']);
    if (st != null) await this.setCapabilityValue('measure_string.df_status', String(st)).catch(this.error);
  }

  /**
   * Fetches firmware info and updates the firmware_version capability.
   * @private
   */
  async _updateFirmwareInfo() {
    try {
      const ota = await this.api.getOtaInfo();
      if (ota?.installed_version && this.hasCapability('measure_string.firmware_version')) {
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
    this._zonesSupported = true;
    await this.setAvailable();

    this.homey.clearInterval(this.pollingInterval);
    this.pollingInterval = this.homey.setInterval(() => {
      this.updateStatus().catch((err) => this.log('Poll error:', err.message));
    }, (newSettings.refreshInterval ?? 30) * 1000);
    await this.updateStatus().catch((err) => this.log('Poll after settings change failed:', err.message));
  }

  async onDeleted() {
    this.homey.clearInterval(this.pollingInterval);
    if (this.otaPollingInterval) this.homey.clearInterval(this.otaPollingInterval);
    this.log('IthoDemandFlowWifi has been deleted');
  }

  onDiscoveryResult(discoveryResult) {
    return discoveryResult.id === (this.getStoreValue('discoveryId') ?? this.getData().id);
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
