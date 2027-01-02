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


// Which file may import which. "tests/lint-imports.js" reads the source tree and hands it to
// findViolations(); this file only decides.
//
// Tare Topbar runs as two programs that cannot see each other: the top bar inside GNOME Shell
// ("extension.js") and the settings window ("prefs.js", "src/prefs" and the settings pages of the
// copied projects). A file that loads a library of the other program fails when it is loaded, and
// nowhere sooner.

// Only GNOME Shell has these.
const SHELL_LIBRARIES = ['Clutter', 'Cogl', 'Meta', 'Mtk', 'Shell', 'St'];
const SHELL_RESOURCES = 'resource:///org/gnome/shell/';

// Only the settings window has these.
const SETTINGS_LIBRARIES = ['Adw', 'Gdk', 'Gsk', 'Gtk'];
const SETTINGS_RESOURCES = 'resource:///org/gnome/Shell/Extensions/';

const COMMENT_LINE = /^\s*(?:\/\/|\/?\*).*$/gm;

const STATIC_IMPORT = /^(?:import|export)\s+(?:[\w\s{},*$]+\sfrom\s+)?['"]([^'"]+)['"]/gm;

// import() of a fixed path.
const DYNAMIC_IMPORT = /\bimport\(\s*['"]([^'"]+)['"]/g;

// The older way to load a library, which the copied projects still use in places:
// "imports.gi.Meta.something" and "const {St, Clutter} = imports.gi".
const LEGACY_LIBRARY = /\bimports\.gi\.(\w+)/g;
const LEGACY_LIBRARIES = /\{([^{}]+)\}\s*=\s*imports\.gi\b(?!\.)/g;

/** What a source file imports, as it is written. A library loaded the older way is given as "gi://Name". */
export function parseImports(source) {
    const code = source.replace(COMMENT_LINE, '');
    const captured = pattern => [...code.matchAll(pattern)].map(match => match[1]);
    const legacy = [
        ...captured(LEGACY_LIBRARY),
        ...captured(LEGACY_LIBRARIES).flatMap(names => names.split(',').map(name => name.split(':')[0].trim())),
    ];
    return [
        ...captured(STATIC_IMPORT),
        ...captured(DYNAMIC_IMPORT),
        ...legacy.filter(name => name !== '').map(name => `gi://${name}`),
    ];
}

/** "gi://Gtk?version=4.0" gives "Gtk". Anything that is not a library gives null. */
export function libraryName(target) {
    const match = /^gi:\/\/(\w+)/.exec(target);
    return match ? match[1] : null;
}

/** Whether a target is a file of this project. Libraries and resources have a scheme; "system" and "cairo" are GJS's. */
export function isLocal(target) {
    return target.endsWith('.js') && !target.includes(':');
}

function isSettingsSide(file) {
    return file === 'prefs.js' || /^src\/(?:prefs|\w+\/preferences)\//.test(file);
}

function isShellOnly(target) {
    return target.startsWith(SHELL_RESOURCES) || SHELL_LIBRARIES.includes(libraryName(target));
}

function isSettingsOnly(target) {
    return target.startsWith(SETTINGS_RESOURCES) || SETTINGS_LIBRARIES.includes(libraryName(target));
}

/** The chain of imports from a file to the first target it can reach that `isWanted` accepts, or null. */
function findChain(graph, start, isWanted) {
    const seen = new Set([start]);
    const queue = [[start]];
    while (queue.length > 0) {
        const chain = queue.shift();
        for (const target of graph.get(chain[chain.length - 1]) ?? []) {
            if (isWanted(target)) return [...chain, target];
            if (!isLocal(target) || seen.has(target)) continue;
            seen.add(target);
            queue.push([...chain, target]);
        }
    }
    return null;
}

/**
 * Checks every import against the rules. Returns one sentence for each import that breaks one.
 *
 * A file of the settings window may import only its own side and the shared files, and a shared file
 * only shared files. So every step of a chain is checked, and no chain can end in the other program.
 *
 * graph: Map of a file to what it imports. Files are paths from the repository root, and so are
 *        the local imports; a library or a resource stays as it is written.
 * rules.shared: files that both programs load.
 * rules.shellFree: files that gjs can load by itself, with everything they import.
 */
export function findViolations(graph, rules) {
    const violations = [];
    const shared = new Set(rules.shared);
    const sharedInUse = new Set();

    for (const [file, targets] of graph) {
        const settingsSide = isSettingsSide(file);
        for (const target of targets) {
            if (isLocal(target) && !graph.has(target)) {
                violations.push(`${file} imports ${target}, but there is no such file.`);
                continue;
            }
            if (settingsSide || shared.has(file)) {
                if (shared.has(target)) sharedInUse.add(target);
                if (isShellOnly(target))
                    violations.push(`${file} imports ${target}, which only GNOME Shell has, but the settings window loads this file.`);
                else if (isLocal(target) && !isSettingsSide(target) && !shared.has(target))
                    violations.push(`${file} imports ${target}, which belongs to the top bar, but the settings window loads this file. Only the settings pages and the shared files are open to it.`);
            }
            if (!settingsSide) {
                if (isSettingsOnly(target))
                    violations.push(`${file} imports ${target}, which only the settings window has, but GNOME Shell loads this file.`);
                else if (isLocal(target) && isSettingsSide(target))
                    violations.push(`${file} imports ${target}, which belongs to the settings window, but GNOME Shell loads this file.`);
            }
        }
    }

    for (const file of shared) {
        if (!graph.has(file))
            violations.push(`${file} is listed as shared, but there is no such file.`);
        else if (!sharedInUse.has(file))
            violations.push(`${file} is listed as shared, but the settings window does not load it. Remove it from the list.`);
    }

    for (const file of rules.shellFree) {
        if (!graph.has(file)) {
            violations.push(`${file} is listed as free of GNOME Shell, but there is no such file.`);
            continue;
        }
        const chain = findChain(graph, file, target => isShellOnly(target) || isSettingsOnly(target));
        if (chain)
            violations.push(`${file} must load without GNOME Shell and the settings window, but reaches a library of theirs: ${chain.join(' -> ')}`);
    }

    return violations;
}
