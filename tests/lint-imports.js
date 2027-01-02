/*
* Dhruva GNOME Extension
* Copyright (C) 2026 NarkAgni
*
* This program is free software: you can redistribute it and/or modify
* it under the terms of the GNU General Public License as published by
* the Free Software Foundation, either version 3 of the License, or
* any later version.
*
* This program is distributed in the hope that it will be useful,
* but WITHOUT ANY WARRANTY; without even the implied warranty of
* MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
* GNU General Public License for more details.
*
* You should have received a copy of the GNU General Public License
* along with this program. If not, see <https://www.gnu.org/licenses/>.
*/


// Checks that no file imports across a boundary it must not cross. Run it with "make check".
// What a boundary is, and why, is in "tests/lib/importRules.js".

import System from 'system';

import { findViolations } from './lib/importRules.js';
import { listFilesDeep, readImports } from './lib/project.js';

// Loaded by the top bar and by the settings window, so they may use only what both have.
const SHARED = [
    'src/bluetooth/lib/devices/gattBas/gattBasConfig.js',
    'src/bluetooth/lib/serviceVersion.js',
    'src/bluetooth/lib/upower/upowerHelper.js',
    'src/bluetooth/lib/widgets/iconGroups.js',
    'src/core/Modules.js',
];

// What the unit tests load must load without GNOME Shell, and so must the rules of the see-through
// bar, also the ones that no test loads yet. "tests/run.js" loads every test.
const SHELL_FREE = ['tests/run.js', ...listFilesDeep('src/transparency', '.js')];

const files = ['extension.js', 'prefs.js', ...listFilesDeep('src', '.js'), ...listFilesDeep('tests', '.js')];
const graph = new Map(files.map(file => [file, readImports(file)]));

const violations = findViolations(graph, { shared: SHARED, shellFree: SHELL_FREE });
for (const violation of violations) printerr(`ERROR: ${violation}`);

if (violations.length > 0) System.exit(1);
print(`OK: ${graph.size} files import only what they may.`);
