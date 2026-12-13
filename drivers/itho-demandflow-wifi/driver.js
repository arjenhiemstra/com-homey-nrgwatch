'use strict';

const Homey = require('homey');
const WebClient = require('../../lib/web-client');
const NRGWatchApi = require('../../lib/nrgwatch-api');

/**
 * DemandFlow / QualityFlow: a plenum with valves per room on the suction side of a fan.
 * Pairing offers the unit (status, plenum CO2, exhaust fan), one fan device per configured
 * remote (virtual and RF send remotes, the unit is driven through its remotes) and, on
 * firmware with the zones endpoint, one device per zone the unit reports values for.
 */
module.exports = class IthoDemandFlowWifiDriver extends Homey.Driver {

  /**
   * onInit is called when the driver is initialized.
   */
  async onInit() {
    this.devices = [];
    this.results = [];
    this.webClient = new WebClient();
    this.log('IthoDemandFlowWifiDriver has been initialized');
  }

  async onPair(session) {
    const discoveryStrategy = this.homey.discovery.getStrategy('itho-demandflow-wifi');
    const discoveryResults = discoveryStrategy.getDiscoveryResults();

    this.log('searching for itho-demandflow-wifi');

    session.setHandler('showView', async (view) => {
      this.log('currentView:', { view });

      if (view === 'loading') {
        if (Object.values(discoveryResults).length) {
          this.results = Object.values(discoveryResults);
          await session.showView('get_data');
        } else {
          await session.showView('set_ip');
        }
      }

      if (view === 'get_data') {
        this.deviceArray = this.getDeviceArray();
        this.devices = await this.waitForResults(this);
        await session.showView('set_settings');
      }
    });

    session.setHandler('set_ip', async (data) => {
      this.log('set_ip', data);
      this.results = [{ address: data.ip, name: data.name }];
      await session.showView('get_data');
      return true;
    });

    session.setHandler('set_settings', async (data) => {
      this.log('set_settings', data);

      this.deviceArray = this.getDeviceArray(data.username ? data.username : null, data.password ? data.password : null);
      this.devices = await this.waitForResults(this);

      const entries = [];
      let seen = 0;
      for (const base of this.devices) {
        base.settings = {
          host: base.settings.host,
          username: data.username || '',
          password: data.password || '',
          isAuthenticated: !!data.username,
          refreshInterval: parseInt(data.refreshInterval, 10) || 30,
        };
        const found = await this.findDemandFlowDevices(base, data);
        if (found) {
          seen += 1;
          entries.push(...found);
        }
      }
      if (this.devices.length && !seen) {
        return this.homey.__('pair.not_demandflow');
      }
      this.devices = entries;

      await session.showView('list_devices');
      return true;
    });

    session.setHandler('list_devices', async () => {
      this.homey.app.log('Found devices - ', this.devices);
      return this.devices;
    });
  }

  /**
   * Builds the entries of one module: the unit, one per configured remote and one per zone.
   * Returns null when the module is not connected to a DemandFlow or QualityFlow.
   * @param {Object} base - Base device entry (name, data, settings)
   * @param {Object} data - Pair form data (username, password)
   * @returns {Promise<Array<Object>|null>} Device entries
   */
  async findDemandFlowDevices(base, data) {
    const api = new NRGWatchApi();
    api.setHomeyObject(this.homey);
    api.setSettings(base.settings.host, data.username || '', data.password || '', !!data.username, false, 0, true);

    let info;
    try {
      info = await api.getDeviceInfo();
    } catch (error) {
      this.log('deviceinfo failed:', error.message);
      return null;
    }
    if (!NRGWatchApi.isDemandFlow(info)) return null;

    const entries = [{
      name: base.name,
      data: { id: base.data.id },
      store: { discoveryId: base.data.id, role: 'unit' },
      settings: base.settings,
    }];

    const remotes = [];
    for (const vr of await api.getVirtualRemotes().catch(() => [])) {
      remotes.push({ kind: 'vr', remote: vr });
    }
    for (const rf of await api.getRemotes().catch(() => [])) {
      if (rf.remfuncname === 'send') remotes.push({ kind: 'rf', remote: rf });
    }
    for (const { kind, remote } of remotes) {
      entries.push({
        name: `${base.name} - ${remote.name || `${kind} ${remote.index}`}`,
        data: { id: `${base.data.id}-${kind}-${remote.index}` },
        store: {
          discoveryId: base.data.id, role: 'remote', remoteKind: kind, remoteIndex: Number(remote.index),
        },
        settings: base.settings,
      });
    }

    // Zones need firmware 3.4.0-beta3 or newer; older firmware answers 404 and gets no zone entries
    const zones = await api.getDemandFlowZones().catch(() => null);
    for (const zone of (zones?.zones || [])) {
      if (!zone || !zone.zone) continue;
      if (!['co2', 'valve', 'flow', 'rh'].some((k) => zone[k])) continue;
      entries.push({
        name: `${base.name} - ${zone.name || zone.unit_name || `${this.homey.__('demandflow.zone')} ${zone.zone}`}`,
        data: { id: `${base.data.id}-zone-${zone.zone}` },
        store: { discoveryId: base.data.id, role: 'zone', zone: Number(zone.zone) },
        settings: base.settings,
      });
    }
    return entries;
  }

  getDeviceArray(username = null, password = null) {
    const devicesFound = [];

    this.results.forEach((r) => {
      const ip = r.address;
      const host = r.name || r.host || r.address;
      this.log(`getDeviceArray - connecting to: ${host}`);
      this.webClient.testConnection(ip, username, password)
        .then(() => {
          this.log(`getDeviceArray - connected to: ${host}`);
          devicesFound.push({ address: ip, name: host });
        }).catch(this.error);
    });

    return devicesFound;
  }

  findDevices(ctx, deviceArray) {
    const devices = [];
    for (const device of deviceArray) {
      devices.push({
        name: device.name,
        data: { id: device.name },
        settings: { host: device.address },
      });
    }
    return devices;
  }

  async waitForResults(ctx, retry = 10) {
    for (let i = 1; i <= retry; i++) {
      ctx.log(`findDevices - try: ${i}`);
      await this.sleep(1000);

      if (ctx.deviceArray.length && i > 5) {
        return ctx.findDevices(ctx, ctx.deviceArray);
      }
      if (i === retry) {
        return [];
      }
    }
    return [];
  }

  async sleep(ms) {
    return new Promise((resolve) => {
      this.homey.setTimeout(resolve, ms);
    });
  }
};
