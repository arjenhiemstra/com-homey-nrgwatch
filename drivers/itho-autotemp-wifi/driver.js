'use strict';

const Homey = require('homey');
const WebClient = require('../../lib/web-client');
const NRGWatchApi = require('../../lib/nrgwatch-api');

module.exports = class IthoAutotempWifiDriver extends Homey.Driver {

  /**
   * onInit is called when the driver is initialized.
   */
  async onInit() {
    this.devices = [];
    this.results = [];
    this.webClient = new WebClient();
    this.log('IthoAutotempWifiDriver has been initialized');
  }

  async onPair(session) {
    const discoveryStrategy = this.homey.discovery.getStrategy('itho-autotemp-wifi');
    const discoveryResults = discoveryStrategy.getDiscoveryResults();

    this.log('searching for itho-autotemp-wifi');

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

      // Only modules connected to an AutoTemp are offered
      const autotemps = [];
      for (const device of this.devices) {
        device.settings = {
          host: device.settings.host,
          username: data.username || '',
          password: data.password || '',
          isAuthenticated: !!data.username,
          refreshInterval: parseInt(data.refreshInterval, 10) || 30,
        };
        if (await this.isAutotemp(device, data)) autotemps.push(device);
      }
      if (this.devices.length && !autotemps.length) {
        return this.homey.__('pair.not_autotemp');
      }
      this.devices = autotemps;

      await session.showView('list_devices');
      return true;
    });

    session.setHandler('list_devices', async () => {
      this.homey.app.log('Found devices - ', this.devices);
      return this.devices;
    });
  }

  /**
   * True when the module reports an AutoTemp as the connected unit (REST API v2).
   * @param {Object} device - Device entry (name, data, settings)
   * @param {Object} data - Pair form data (username, password)
   * @returns {Promise<boolean>}
   */
  async isAutotemp(device, data) {
    try {
      const api = new NRGWatchApi();
      api.setHomeyObject(this.homey);
      api.setSettings(device.settings.host, data.username || '', data.password || '', !!data.username, false, 0, true);
      const info = await api.getDeviceInfo();
      return NRGWatchApi.isAutotemp(info);
    } catch (error) {
      this.log('isAutotemp skipped:', error.message);
      return false;
    }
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
