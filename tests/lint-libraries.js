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


// Checks that the build runner has every library the tests load. A desktop has them all, so a
// missing one would otherwise only show up on GitHub. Run it with "make check".

import System from 'system';

import { isLocal, libraryName } from './lib/importRules.js';
import { readImports, readText } from './lib/project.js';

const INSTALL_SCRIPT = '.github/scripts/install-build-tools.sh';

// These come with gjs itself.
const BUILT_IN = ['GLib', 'GObject', 'Gio'];

/** Follows the imports from a file. Returns a Map of library name to the first file that loads it. */
function findLibraries(entry) {
    const libraries = new Map();
    const seen = new Set();
    const queue = [entry];
    while (queue.length > 0) {
        const file = queue.pop();
        if (seen.has(file)) continue;
        seen.add(file);

        for (const target of readImports(file)) {
            const name = libraryName(target);
            if (name && !libraries.has(name)) libraries.set(name, file);
            if (isLocal(target)) queue.push(target);
        }
    }
    return libraries;
}

const packages = readText(INSTALL_SCRIPT).match(/^\s*gir1\.2-\S+$/gm) ?? [];
const isInstalled = name => packages.some(line => line.trim().startsWith(`gir1.2-${name.toLowerCase()}-`));

let missing = 0;
for (const [name, file] of findLibraries('tests/run.js')) {
    if (BUILT_IN.includes(name) || isInstalled(name)) continue;
    missing++;
    printerr(`ERROR: the tests load ${name} (from ${file}), but ${INSTALL_SCRIPT} has no gir1.2-${name.toLowerCase()}-* package.`);
}

if (missing > 0) System.exit(1);
print('OK: the build runner has every library the tests load.');
