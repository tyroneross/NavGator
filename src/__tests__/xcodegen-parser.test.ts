import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { scan, discoverStackRoots } from '../scanner.js';
import { scanXcodeGen, isXcodeGenSpec } from '../scanners/xcode/xcodegen-parser.js';

let root: string;
const write = (file: string, text: string): void => {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  fs.writeFileSync(path.join(root, file), text);
};
const spec = `name: Demo
packages:
  RenderPackage:
    url: https://example.invalid/render
    exactVersion: 1.0.0
targets:
  Core:
    type: library.static
    platform: macOS
    sources: [Core]
  Demo:
    type: application
    platform: macOS
    sources:
      - path: App
        excludes: [Legacy]
    dependencies:
      - target: Core
      - package: RenderPackage
`;
beforeEach(() => { root = fs.mkdtempSync(path.join(os.tmpdir(), 'navgator-xcodegen-targets-')); });
afterEach(() => { fs.rmSync(root, { recursive: true, force: true }); });

describe('source-only XcodeGen targets', () => {
  it('does not treat unrelated project YAML as a stack boundary', () => {
    write('wrapper/project.yml', 'targets: [documentation, lint]\n');
    write('wrapper/ios/Package.swift', '// swift-tools-version: 6.0\n');
    expect(isXcodeGenSpec(path.join(root, 'wrapper/project.yml'), root)).toBe(false);
    expect(discoverStackRoots(root, false).map(r => r.origin)).toEqual(['wrapper/ios']);
    write('project.yml', 'targets:\n  docs:\n    output: docs.html\npackages:\n  unrelated: {}\n');
    expect(scanXcodeGen(root, root).components).toEqual([]);
  });

  it('expands YAML anchor merges instead of silently dropping target fields', () => {
    write('project.yml', 'name: Demo\nbase: &base\n  type: library.static\n  sources: [Core]\ntargets:\n  Core:\n    <<: *base\n');
    write('Core/Store.swift', 'public struct Store {}');
    const result = scanXcodeGen(root, root);
    expect(result.components.find(c => c.name === 'Core')?.metadata?.['targetType']).toBe('static-library');
    expect(result.connections.map(c => c.to.location?.file)).toEqual(['Core/Store.swift']);
  });

  it('rescans changes to included specs and preserves a no-change cache', async () => {
    write('project.yml', 'include: [targets.yml]\n');
    write('targets.yml', spec);
    write('Core/Store.swift', 'public struct Store {}');
    const first = await scan(root, { mode: 'full', noAudit: true });
    expect(first.status).toBe('completed');
    expect((await scan(root, { mode: 'auto', noAudit: true })).status).toBe('noop');
    write('targets.yml', spec.replace('library.static', 'library.dynamic'));
    const next = await scan(root, { mode: 'auto', noAudit: true });
    expect(next.status).toBe('completed');
    if (next.status === 'completed') expect(next.components.find(c => c.name === 'Core')?.metadata?.['targetType']).toBe('dynamic-library');
  }, 30000);

  it('honors parent-directory includes and invalidates JSON include changes', async () => {
    write('ios/project.yml', 'include: [../shared.json]\n');
    const included = { targets: { Core: { type: 'library.static', sources: ['Core'] } } };
    write('shared.json', JSON.stringify(included));
    write('Core/Store.swift', 'public struct Store {}');
    expect((await scan(root, { mode: 'full', noAudit: true })).status).toBe('completed');
    included.targets.Core.type = 'library.dynamic';
    write('shared.json', JSON.stringify(included));
    const result = await scan(root, { mode: 'auto', noAudit: true });
    expect(result.status).toBe('completed');
    if (result.status === 'completed') expect(result.components.find(c => c.name === 'Core')?.metadata?.['targetType']).toBe('dynamic-library');
  }, 30000);

  it('maps target type, exact membership, local dependencies, and declared packages', () => {
    write('project.yml', spec);
    write('Core/Store.swift', 'public struct Store {}');
    write('App/Screen.swift', 'import Core\nstruct Screen { let store = Store() }');
    write('App/Legacy/Old.swift', 'struct Old {}');
    const result = scanXcodeGen(root, root);
    const names = new Map(result.components.map(c => [c.component_id, c.name]));
    expect(result.components.find(c => c.name === 'Core')?.metadata?.['targetType']).toBe('static-library');
    expect(result.connections.filter(c => c.connection_type === 'imports').map(c => `${names.get(c.from.component_id)} -> ${names.get(c.to.component_id)}`).sort()).toEqual(['Demo -> Core', 'Demo -> RenderPackage']);
    expect(result.connections.filter(c => c.connection_type === 'target-contains').map(c => c.to.location?.file).sort()).toEqual(['App/Screen.swift', 'Core/Store.swift']);
    expect(result.components.every(c => c.source.config_files[0] === 'project.yml')).toBe(true);
  });

  it('discovers nested specs and rescans a changed manifest instead of noop', async () => {
    write('ios/project.yml', spec);
    write('ios/Core/Store.swift', 'public struct Store {}');
    write('ios/App/Screen.swift', 'import Core\nstruct Screen { let store = Store() }');
    const first = await scan(root, { mode: 'full', noAudit: true });
    expect(first.status).toBe('completed');
    if (first.status !== 'completed') return;
    expect(first.components.some(c => c.name === 'Core' && c.tags?.includes('xcodegen-target'))).toBe(true);
    const core = first.components.find(c => c.name === 'Core' && c.tags?.includes('xcodegen-target'))!;
    expect(first.connections.some(c => c.connection_type === 'uses-package' && c.from.location?.file === 'ios/App/Screen.swift' && c.to.component_id === core.component_id)).toBe(true);
    expect(first.connections.some(c => c.connection_type === 'target-contains' && c.to.location?.file === 'ios/Core/Store.swift')).toBe(true);
    write('ios/project.yml', spec.replace('library.static', 'library.dynamic'));
    const next = await scan(root, { mode: 'auto', noAudit: true });
    expect(next.status).toBe('completed');
    if (next.status !== 'completed') return;
    expect(next.components.find(c => c.name === 'Core' && c.tags?.includes('xcodegen-target'))?.metadata?.['targetType']).toBe('dynamic-library');
  }, 30000);

  it('resolves local includes and warns for unsupported templates or invalid YAML', () => {
    write('project.yml', 'include: [targets.yml]\n');
    write('targets.yml', spec + 'targetTemplates:\n  Base: {}\n');
    expect(scanXcodeGen(root, root).components.some(c => c.name === 'Core')).toBe(true);
    expect(scanXcodeGen(root, root).warnings.some(w => w.message.includes('not expanded'))).toBe(true);
    write('project.yml', 'targets: [\n');
    expect(scanXcodeGen(root, root).warnings.some(w => w.message.includes('could not be parsed'))).toBe(true);
  });
});
