// SPDX-License-Identifier: GPL-3.0-or-later
// Part of Tare Topbar. Copyright (C) 2026 Miguel Mariz.

import { isLevelCharging } from '../src/bluetooth/lib/charging.js';
import { test, assertEqual } from './lib/assert.js';

// Earbuds report up to three batteries and the icon shows one level: the bolt belongs to the
// battery that level is from.
test('charging: the icon charges when the battery it shows does', () => {
    const buds = {
        computedBatteryLevel: 40,
        battery1Level: 40, battery1Status: 'charging',
        battery2Level: 60, battery2Status: 'discharging',
        battery3Level: 90, battery3Status: 'discharging',
    };
    assertEqual(isLevelCharging(buds), true, 'the lower earbud charges:');
    assertEqual(isLevelCharging({ ...buds, battery1Status: 'discharging', battery2Status: 'charging' }), false,
        'only the other earbud charges:');
    assertEqual(isLevelCharging({ ...buds, battery1Status: 'discharging', battery3Status: 'charging' }), false,
        'only the case charges:');
});

test('charging: a device that says nothing about it does not charge', () => {
    assertEqual(isLevelCharging({}), false, 'no properties:');
    assertEqual(isLevelCharging({ computedBatteryLevel: 50, battery1Level: 50, battery1Status: 'not-reported' }), false,
        'not reported:');
});
