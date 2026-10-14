/** Source-only XcodeGen target/package/dependency mapping. No generation or builds. */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { globSync } from '../../sorted-glob.js';
import { parse } from 'yaml';
import { generateComponentId, generateConnectionId } from '../../types.js';
import { mapTargetToComponent } from './pbxproj-parser.js';
const record = (v) => v !== null && typeof v === 'object' && !Array.isArray(v) ? v : {};
const list = (v) => Array.isArray(v) ? v : v === undefined ? [] : [v];
const types = {
    application: 'app', 'app-extension': 'extension', 'bundle.unit-test': 'test',
    'bundle.ui-testing': 'test', framework: 'framework', 'framework.static': 'static-library',
    'library.static': 'static-library', 'library.dynamic': 'dynamic-library',
};
/** Track local include inputs as well as the entry spec for cache invalidation. */
export function xcodeGenSpecFiles(projectRoot, entryFile) {
    const seen = new Set();
    const visit = (file) => {
        const abs = path.resolve(file);
        const rel = path.relative(projectRoot, abs);
        if (rel.startsWith('../') || path.isAbsolute(rel) || seen.has(abs))
            return;
        seen.add(abs);
        try {
            const spec = record(parse(fs.readFileSync(abs, 'utf8'), { merge: true, maxAliasCount: 100, uniqueKeys: true }));
            for (const include of list(spec['include'])) {
                const value = typeof include === 'string' ? include : record(include)['path'];
                if (typeof value === 'string')
                    visit(path.resolve(path.dirname(abs), value));
            }
        }
        catch { /* The mapping pass reports unreadable or invalid input. */ }
    };
    visit(entryFile);
    return [...seen].sort();
}
export function isXcodeGenSpec(file, projectRoot = path.dirname(file)) {
    return xcodeGenSpecFiles(projectRoot, file).some(input => {
        try {
            const spec = record(parse(fs.readFileSync(input, 'utf8'), { merge: true, maxAliasCount: 100, uniqueKeys: true }));
            return Object.values(record(spec['targets'])).some(value => {
                const target = record(value);
                const type = target['type'];
                return (typeof type === 'string' && (type in types || type === 'tool' || type === 'bundle'))
                    || Boolean(target['templates']);
            });
        }
        catch {
            return false;
        }
    });
}
export function scanXcodeGen(projectRoot, stackRoot) {
    const result = { components: [], connections: [], warnings: [] };
    const main = ['project.yml', 'project.yaml'].map(f => path.join(stackRoot, f)).find(f => fs.existsSync(f));
    if (!main)
        return result;
    if (!isXcodeGenSpec(main, projectRoot)) {
        try {
            parse(fs.readFileSync(main, 'utf8'), { merge: true, maxAliasCount: 100, uniqueKeys: true });
        }
        catch (e) {
            result.warnings.push({ type: 'parse_error', file: path.relative(projectRoot, main), message: `XcodeGen spec could not be parsed: ${e.message}` });
        }
        return result;
    }
    const targets = new Map();
    const packages = new Map();
    const visited = new Set();
    const warn = (file, message) => { result.warnings.push({ type: 'low_confidence', file, message }); };
    const relative = (f) => path.relative(projectRoot, f).split(path.sep).join('/');
    function read(file) {
        const abs = path.resolve(file);
        const rel = relative(abs);
        if (rel.startsWith('../') || path.isAbsolute(rel)) {
            warn(rel, 'XcodeGen include outside the scan root was not read');
            return;
        }
        if (visited.has(abs))
            return;
        visited.add(abs);
        try {
            const spec = record(parse(fs.readFileSync(abs, 'utf8'), { merge: true, maxAliasCount: 100, uniqueKeys: true }));
            for (const include of list(spec['include'])) {
                const value = typeof include === 'string' ? include : record(include)['path'];
                if (typeof value === 'string')
                    read(path.resolve(path.dirname(abs), value));
            }
            for (const [name, value] of Object.entries(record(spec['targets'])))
                targets.set(name, { spec: record(value), file: abs });
            for (const [name, value] of Object.entries(record(spec['packages'])))
                packages.set(name, { spec: record(value), file: abs });
            if (spec['targetTemplates'] || spec['fileGroups'] || spec['projectReferences'])
                warn(rel, 'XcodeGen templates, fileGroups, or external project references are not expanded; target mapping may be partial');
        }
        catch (e) {
            warn(rel, `XcodeGen spec could not be parsed: ${e.message}`);
        }
    }
    read(main);
    const timestamp = Date.now();
    const targetIds = new Map();
    const packageIds = new Map();
    function connect(from, to, file, symbol, type, toFile) {
        const rel = relative(file);
        result.connections.push({ connection_id: generateConnectionId(type),
            from: { component_id: from, location: { file: rel, line: 1 } },
            to: { component_id: to, ...(toFile ? { location: { file: toFile, line: 1 } } : {}) },
            connection_type: type, code_reference: { file: rel, symbol, line_start: 1 },
            description: `${symbol} (${type})`, detected_from: 'xcodegen-parser', confidence: 1,
            timestamp, last_verified: timestamp });
    }
    for (const [name, pkg] of packages) {
        const id = generateComponentId('spm', `${relative(pkg.file)}:${name}`);
        packageIds.set(name, id);
        result.components.push({ component_id: id, name, type: 'spm',
            role: { purpose: `XcodeGen package ${name}`, layer: 'backend', critical: false },
            source: { detection_method: 'auto', config_files: [relative(pkg.file)], confidence: 1 },
            connects_to: [], connected_from: [], status: 'active', tags: ['swift', 'xcodegen-package'],
            metadata: { url: pkg.spec['url'], origin_root: relative(stackRoot) || '.' }, timestamp, last_updated: timestamp });
    }
    for (const [name, target] of targets) {
        const rawType = target.spec['type'];
        const component = mapTargetToComponent({ name, type: types[String(rawType)] ?? 'other', sourceFiles: [],
            syncedFolders: [], frameworks: [], deploymentTargets: {} }, timestamp);
        component.source.config_files = [relative(target.file)];
        component.tags?.push('xcodegen-target');
        component.metadata = { ...component.metadata, origin_root: relative(stackRoot) || '.', declaredType: rawType };
        targetIds.set(name, component.component_id);
        result.components.push(component);
        if (target.spec['templates'])
            warn(relative(target.file), `Target ${name} uses templates that are not expanded`);
        const members = new Set();
        for (const source of list(target.spec['sources'])) {
            const entry = typeof source === 'string' ? { path: source } : record(source);
            if (typeof entry['path'] !== 'string' || entry['type'] === 'folder' || entry['buildPhase'] === 'resources')
                continue;
            const dir = path.dirname(target.file);
            const sourcePath = entry['path'];
            if (entry['includes'])
                warn(relative(target.file), `Target ${name} source includes are not expanded; membership is partial`);
            const abs = path.resolve(dir, sourcePath);
            if (relative(abs).startsWith('../')) {
                warn(relative(target.file), `Target ${name} source outside scan root was skipped`);
                continue;
            }
            if (!fs.existsSync(abs))
                continue;
            const isDir = fs.statSync(abs).isDirectory();
            const pattern = isDir ? `${sourcePath}/**/*.{swift,m,mm,h}` : sourcePath;
            const ignore = list(entry['excludes']).filter((v) => typeof v === 'string')
                .flatMap(v => [`${sourcePath}/${v}`, `${sourcePath}/${v}/**/*`]);
            for (const member of globSync(pattern, { cwd: dir, ignore, nodir: true, follow: false })) {
                const file = relative(path.resolve(dir, member));
                if (members.has(file))
                    continue;
                members.add(file);
                connect(component.component_id, `FILE:${file}`, target.file, name, 'target-contains', file);
            }
        }
    }
    for (const [name, target] of targets) {
        for (const dependency of list(target.spec['dependencies'])) {
            const dep = record(dependency);
            const targetName = dep['target'];
            const packageName = dep['package'];
            const to = typeof targetName === 'string' ? targetIds.get(targetName)
                : typeof packageName === 'string' ? packageIds.get(packageName) : undefined;
            if (to)
                connect(targetIds.get(name), to, target.file, String(targetName ?? packageName), 'imports');
            else if (targetName || packageName)
                warn(relative(target.file), `Target ${name} dependency ${String(targetName ?? packageName)} is unresolved`);
            else if (dep['framework'] || dep['sdk'] || dep['carthage'])
                warn(relative(target.file), `Target ${name} has a framework/sdk/carthage dependency that is not mapped`);
        }
    }
    return result;
}
//# sourceMappingURL=xcodegen-parser.js.map