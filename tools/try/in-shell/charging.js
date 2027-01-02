// SPDX-License-Identifier: GPL-3.0-or-later
// Part of Tare Topbar. Copyright (C) 2026 Miguel Mariz.

// Gives the Bluetooth part a mouse that BlueZ reports a level for and helpers/upower-service.js
// a state. global._charging: whether the bar, the hover menu and Quick Settings say it charges, step by step.
// The mouse and the monitor it listens to are left in global._chargingMouse and
// global._chargingMonitor, for the scenario to look at and to destroy.
(async () => {
    const { Gio, GLib, GObject } = imports.gi;
    const ext = Main.extensionManager.lookup('tare-topbar@tare-os');
    const base = 'file://' + ext.path + '/src/bluetooth/lib/';
    const { ChargingMonitor } = await import(base + 'charging.js');
    const { WidgetManagerBluez } = await import(base + 'widgetManagerBluez.js');
    const { WidgetManagerUPower } = await import(base + 'upower/widgetManagerUPower.js');
    const { MultimodeIndicator } = await import(base + 'widgets/multimodeIndicator.js');
    const { BatterySetWidget } = await import(base + 'widgets/batterySetWidget.js');
    const data = await import(base + 'dataHandler.js');
    const meter = ext.stateObj._modules.get('bluetooth')._meter;
    const wait = ms => new Promise(resolve => GLib.timeout_add(0, ms, () => {
        resolve();
        return false;
    }));
    const upower = (method, args = null) => new Promise((resolve, reject) => Gio.DBus.session.call(
        'org.freedesktop.UPower', '/org/freedesktop/UPower', 'org.freedesktop.UPower.Test', method, args,
        null, Gio.DBusCallFlags.NONE, -1, null, (c, r) => {
            try {
                resolve(c.call_finish(r));
            } catch (e) {
                reject(e);
            }
        }));
    const text = (name, value) => GObject.ParamSpec.string(name, '', '', GObject.ParamFlags.READWRITE, value);
    const flag = (name, value) => GObject.ParamSpec.boolean(name, '', '', GObject.ParamFlags.READWRITE, value);
    const Mouse = GObject.registerClass({
        Properties: {
            'alias': text('alias', 'Test mouse'),
            'address': text('address', 'AA:BB:CC:DD:EE:FF'),
            'icon': text('icon', 'input-mouse'),
            'connected': flag('connected', true),
            'connectable': flag('connectable', true),
            'paired': flag('paired', true),
            'battery-percentage': GObject.ParamSpec.double('battery-percentage', '', '',
                GObject.ParamFlags.READWRITE, 0, 100, 75),
        },
    }, class TareTryMouse extends GObject.Object {
        get_object_path() {
            return '/org/bluez/hci0/dev_TARE_TEST_MOUSE';
        }
    });

    const own = meter.chargingMonitor;
    // In globals only: a variable of this function would keep them in memory.
    global._chargingMonitor = new ChargingMonitor(Gio.DBus.session);
    meter.chargingMonitor = global._chargingMonitor;
    global._chargingMouse = new WidgetManagerBluez(meter, new Mouse(), true, true, 2, 'input-mouse');
    meter.chargingMonitor = own;
    // The Bluetooth part puts the row of a device in Quick Settings; here the scenario does. The
    // row has its icons once it was on the screen.
    meter._bluetoothToggle._deviceSection.addMenuItem(global._chargingMouse.popupMenuItem);
    const { menu } = Main.panel.statusArea.quickSettings;
    menu.open(false);
    meter._bluetoothToggle.menu.open(false);
    await wait(300);
    menu.close(false);
    // What the hover menu shows of the batteries of a device.
    const batteries = new BatterySetWidget(meter.widgetInfo, global._chargingMouse._dataHandler);
    Main.uiGroup.add_child(batteries);
    const look = () => {
        const { indicator, popupMenuItem, _dataHandler } = global._chargingMouse;
        const row = popupMenuItem._batteryIcon?.icon_name;
        return `${indicator._levelWidget._charging}/${_dataHandler.getProps().battery1Status}/${row}/${batteries._battery1StatusLabel?.visible}`;
    };
    const seen = {};
    await wait(500);
    seen.charging = look();
    await upower('SetState', new GLib.Variant('(u)', [2]));
    await wait(300);
    seen.unplugged = look();
    await upower('SetState', new GLib.Variant('(u)', [1]));
    await wait(300);
    seen.pluggedIn = look();
    await upower('Remove');
    await wait(300);
    seen.gone = look();
    await upower('Add');
    await wait(300);
    seen.back = look();
    global._chargingMouse.batteryPercentage = 100;
    seen.full = look();
    global._chargingMouse.batteryPercentage = 75;
    batteries.destroy();
    seen.otherDevice = global._chargingMonitor.isCharging('11:22:33:44:55:66');

    const wired = new WidgetManagerUPower(meter, '/tare/test', 'Test', 'input-mouse', 75, false);
    wired.update(75, true);
    seen.upowerSameLevel = `${wired.indicator._levelWidget._charging}/${wired._dataHandler.getProps().battery1Status}`;
    wired.destroy();

    // Earbuds with an icon for each battery: only the one that charges says so.
    const handler = new data.DataHandler({ ...data.createConfig(), battery1Icon: 'earbuds', battery2Icon: 'input-mouse' },
        { ...data.createProperties(), battery1Level: 50, battery2Level: 50, battery2Status: 'charging' });
    const buds = new MultimodeIndicator({
        toggle: meter, settings: meter.settings, indicatorMode: 2, gIcon: meter.gIcon, path: '/tare/buds',
        alias: 'Test', widgetInfo: meter.widgetInfo, hoverModeEnabled: false, isUnlockSession: false,
    }, handler);
    seen.eachBattery = `${buds._bat1Indicator._levelWidget._charging}/${buds._bat2Indicator._levelWidget._charging}`;
    buds.destroy();

    global._charging = JSON.stringify(seen);
})().catch(e => {
    global._charging = String(e) + ' ' + e.stack;
});
0
