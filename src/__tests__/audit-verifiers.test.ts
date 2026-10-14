/**
 * NavGator audit verifiers tests — Run 2 / D6
 */

import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as crypto from 'crypto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type {
  ArchitectureComponent,
  ArchitectureConnection,
  NavHashes,
} from '../types.js';
import {
  type VerifierContext,
  verifyDedupCollision,
  verifyHallucinatedComponent,
  verifyHallucinatedEdge,
  verifyMissedEdge,
  verifyStaleReference,
  verifyWrongEndpoint,
} from '../audit/verifiers.js';

// ============================================================================
// FIXTURES
// ============================================================================

let workDir: string;

beforeEach(() => {
  workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'navgator-audit-test-'));
});

afterEach(() => {
  fs.rmSync(workDir, { recursive: true, force: true });
});

function makeComponent(overrides: Partial<ArchitectureComponent> = {}): ArchitectureComponent {
  return {
    component_id: 'COMP_npm_x_1234',
    name: 'x',
    type: 'npm',
    role: { purpose: 'pkg', layer: 'backend', critical: false },
    source: { detection_method: 'auto', config_files: ['package.json'], confidence: 1 },
    ...overrides,
  } as ArchitectureComponent;
}

function makeConnection(overrides: Partial<ArchitectureConnection> = {}): ArchitectureConnection {
  return {
    connection_id: 'CONN_imports_abc',
    from: { component_id: 'COMP_a', location: { file: 'a.ts', line: 1 } as never },
    to: { component_id: 'COMP_b', location: { file: 'b.ts', line: 1 } as never },
    connection_type: 'imports',
    code_reference: { file: 'a.ts', symbol: 'foo', line_start: 1, line_end: 1 },
    detected_from: 'test',
    confidence: 0.9,
    timestamp: 0,
    last_verified: 0,
    ...overrides,
  } as ArchitectureConnection;
}

function ctxFor(overrides: Partial<VerifierContext> = {}): VerifierContext {
  return {
    projectRoot: workDir,
    hashes: null,
    componentById: new Map<string, ArchitectureComponent>(),
    isMcpMode: false,
    ...overrides,
  };
}

// ============================================================================
// V1 — HALLUCINATED_COMPONENT
// ============================================================================

describe('verifyHallucinatedComponent', () => {
  // Run 4 F5 — type components carry the declaring file under metadata.file with config_files: [].
  it('F5: metadata.file present and type name declared there → clean', async () => {
    fs.writeFileSync(path.join(workDir, 'Foo.swift'), 'struct Foo: Codable {}\n');
    const comp = makeComponent({ component_id: 'COMP_swift_Foo', name: 'Foo', type: 'component', source: { detection_method: 'auto', config_files: [], confidence: 0.85 }, metadata: { file: 'Foo.swift', line: 1 } });
    const out = await verifyHallucinatedComponent([comp], ctxFor());
    expect(out.defectCount).toBe(0);
    expect(out.unverifiableCount).toBe(0);
    expect(out.samples[0]!.ok).toBe(true);
  });

  it('F5: metadata.file present but the type name is absent from it → defect', async () => {
    fs.writeFileSync(path.join(workDir, 'Bar.swift'), 'struct Bar {}\n');
    const comp = makeComponent({ component_id: 'COMP_swift_Baz', name: 'Baz', type: 'component', source: { detection_method: 'auto', config_files: [], confidence: 0.85 }, metadata: { file: 'Bar.swift', line: 1 } });
    const out = await verifyHallucinatedComponent([comp], ctxFor());
    expect(out.defectCount).toBe(1);
    expect(out.samples[0]!.reason).toContain('type name "Baz" not found');
  });

  it('F5: metadata.file names a file that does not exist → defect', async () => {
    const comp = makeComponent({ component_id: 'COMP_swift_Gone', name: 'Gone', type: 'component', source: { detection_method: 'auto', config_files: [], confidence: 0.85 }, metadata: { file: 'Missing.swift', line: 1 } });
    const out = await verifyHallucinatedComponent([comp], ctxFor());
    expect(out.defectCount).toBe(1);
  });

  it('F5: no config_files and no metadata file → unverifiable, not ok-as-clean (old behaviour: ok with no evidence)', async () => {
    const comp = makeComponent({ component_id: 'COMP_swift_Agg', name: 'protocol:Thing', type: 'component', source: { detection_method: 'auto', config_files: [], confidence: 0.85 }, metadata: {} });
    const out = await verifyHallucinatedComponent([comp], ctxFor());
    expect(out.defectCount).toBe(0);
    expect(out.unverifiableCount).toBe(1);
    expect(out.samples[0]!.unverifiable).toBe(true);
  });

  it('fix2 #2b: a non-identifier name with no metadata.symbol is unverifiable, never a defect (was searched as "81")', async () => {
    fs.writeFileSync(path.join(workDir, 'Conf.swift'), 'extension Conf: Thing {}\n');
    const proto = makeComponent({ component_id: 'COMP_proto', name: 'protocol:Thing', type: 'component', source: { detection_method: 'auto', config_files: [], confidence: 0.85 }, metadata: { conformers: [{ type: 'Conf', file: 'Conf.swift', line: 1 }] } });
    const spawn = makeComponent({ component_id: 'COMP_spawn', name: 'task_spawn_App/Conf.swift:81', type: 'component', source: { detection_method: 'auto', config_files: [], confidence: 0.85 }, metadata: { file: 'Conf.swift', line: 81 } });
    const out = await verifyHallucinatedComponent([proto, spawn], ctxFor());
    expect(out.defectCount).toBe(0);
    expect(out.unverifiableCount).toBe(2);
    expect(out.samples[1]!.reason).toContain('not an identifier');
  });

  it('fix2 #2b: metadata.symbol is the evidence symbol when present', async () => {
    fs.writeFileSync(path.join(workDir, 'Conf.swift'), 'extension Conf: Thing {}\n');
    const ok = makeComponent({ component_id: 'COMP_sym_ok', name: 'protocol:Thing', type: 'component', source: { detection_method: 'auto', config_files: [], confidence: 0.85 }, metadata: { file: 'Conf.swift', symbol: 'Thing' } });
    const bad = makeComponent({ component_id: 'COMP_sym_bad', name: 'protocol:Other', type: 'component', source: { detection_method: 'auto', config_files: [], confidence: 0.85 }, metadata: { file: 'Conf.swift', symbol: 'Other' } });
    const out = await verifyHallucinatedComponent([ok, bad], ctxFor());
    expect(out.samples[0]!.ok).toBe(true);
    expect(out.samples[0]!.unverifiable).toBeUndefined();
    expect(out.samples[1]!.ok).toBe(false);
    expect(out.samples[1]!.reason).toContain('"Other" not found');
  });

  it('positive case: config file does not exist on disk → defect', async () => {
    const comp = makeComponent({ component_id: 'COMP_npm_ghost', source: { detection_method: 'auto', config_files: ['does-not-exist.json'], confidence: 1 } });
    const out = await verifyHallucinatedComponent([comp], ctxFor());
    expect(out.defectCount).toBe(1);
    expect(out.samples[0]!.ok).toBe(false);
  });

  it('negative case: config file exists → clean', async () => {
    fs.writeFileSync(path.join(workDir, 'package.json'), '{}');
    const comp = makeComponent();
    const out = await verifyHallucinatedComponent([comp], ctxFor());
    expect(out.defectCount).toBe(0);
    expect(out.samples[0]!.ok).toBe(true);
  });
});

// ============================================================================
// V2 — HALLUCINATED_EDGE
// ============================================================================

describe('verifyHallucinatedEdge', () => {
  it('positive case: from/to component_ids unresolved → defect', () => {
    const conn = makeConnection({
      from: { component_id: 'GHOST_FROM', location: { file: 'a.ts', line: 1 } as never },
      to: { component_id: 'GHOST_TO' },
    });
    const out = verifyHallucinatedEdge([conn], ctxFor());
    expect(out.defectCount).toBe(1);
    expect(out.samples[0]!.reason).toContain('both endpoints unresolved');
  });

  it('negative case: both endpoints resolve → clean', () => {
    const a = makeComponent({ component_id: 'COMP_a' });
    const b = makeComponent({ component_id: 'COMP_b' });
    const map = new Map<string, ArchitectureComponent>();
    map.set('COMP_a', a);
    map.set('COMP_b', b);
    const out = verifyHallucinatedEdge([makeConnection()], ctxFor({ componentById: map }));
    expect(out.defectCount).toBe(0);
  });
});

// ============================================================================
// V3 — WRONG_ENDPOINT
// ============================================================================

describe('verifyWrongEndpoint', () => {
  it.each([
    ['use crate::inbox::{AgentObservation, Inbox};', 'crate::inbox::AgentObservation', true],
    ['use super::aead::{NONCE_LEN as Size, TAG_LEN};', 'super::aead::NONCE_LEN', true],
    ['use crate::model::{Task, nested::{FastSampler as Sampler}};', 'crate::model::nested::FastSampler', true],
    ['use crate::model::FastSampler as Sampler;', 'crate::model::Sampler', false],
    ['use crate::model::Task as _;', 'crate::model::Task', true],
    ['// worker_core\nfn main() {}', 'worker_core', false],
    ['fn main() { worker_core::daemon_main(); }', 'worker_core', true],
    ['fn f() { crate::inbox::AgentObservation::new(); }', 'crate::inbox::AgentObservation::new', true],
    ['use crate::other::{AgentObservation};', 'crate::inbox::AgentObservation', false],
    ['use crate::inbox::{Inbox};', 'crate::inbox::AgentObservation', false],
    ['use crate::inbox::{Inbox};', 'crate::inbox', false],
    ['// use crate::inbox::AgentObservation;\nconst S: &str = "crate::inbox::AgentObservation";', 'crate::inbox::AgentObservation', false],
  ])('checks canonical Rust paths: %s -> %s', async (source, symbol, ok) => {
    fs.writeFileSync(path.join(workDir, 'source.rs'), source);
    const conn = makeConnection({ code_reference: { file: 'source.rs', symbol } });
    const out = await verifyWrongEndpoint([conn], ctxFor());
    expect(out.samples[0].ok).toBe(ok);
    expect(out.defectCount).toBe(ok ? 0 : 1);
  });

  it('positive case: file present but symbol absent → defect', async () => {
    fs.writeFileSync(path.join(workDir, 'a.ts'), '// nothing relevant here');
    const target = makeComponent({ component_id: 'COMP_b', name: 'targetThingDef' });
    const map = new Map<string, ArchitectureComponent>([['COMP_b', target]]);
    const conn = makeConnection({ code_reference: { file: 'a.ts', symbol: 'fooMissingSymbol' } });
    const out = await verifyWrongEndpoint([conn], ctxFor({ componentById: map }));
    expect(out.defectCount).toBe(1);
  });

  it('negative case: symbol present in file → clean', async () => {
    fs.writeFileSync(path.join(workDir, 'a.ts'), 'export function foo() {}');
    const target = makeComponent({ component_id: 'COMP_b', name: 'foo' });
    const map = new Map<string, ArchitectureComponent>([['COMP_b', target]]);
    const conn = makeConnection({ code_reference: { file: 'a.ts', symbol: 'foo' } });
    const out = await verifyWrongEndpoint([conn], ctxFor({ componentById: map }));
    expect(out.defectCount).toBe(0);
  });

  // Run 3 D2a: path-style symbol regression — \b fails on non-word boundaries
  it('Run 3 path-style symbol present in file → clean (no false defect)', async () => {
    fs.writeFileSync(
      path.join(workDir, 'caller.ts'),
      "import { foo } from './entity-analysis-service';\n"
    );
    const target = makeComponent({ component_id: 'COMP_t', name: 'services/entity-analysis-service' });
    const map = new Map<string, ArchitectureComponent>([['COMP_t', target]]);
    const conn = makeConnection({
      code_reference: { file: 'caller.ts', symbol: './entity-analysis-service' },
    });
    const out = await verifyWrongEndpoint([conn], ctxFor({ componentById: map }));
    expect(out.defectCount).toBe(0);
  });

  it('Run 3 path-style symbol with hyphens (../fixtures/factories) → clean', async () => {
    fs.writeFileSync(
      path.join(workDir, 'test.ts'),
      "import { make } from '../fixtures/factories';\n"
    );
    const map = new Map<string, ArchitectureComponent>();
    const conn = makeConnection({
      code_reference: { file: 'test.ts', symbol: '../fixtures/factories' },
    });
    const out = await verifyWrongEndpoint([conn], ctxFor({ componentById: map }));
    expect(out.defectCount).toBe(0);
  });

  it('Run 3 scoped package symbol (@scope/pkg) present → clean', async () => {
    fs.writeFileSync(
      path.join(workDir, 'a.ts'),
      "import x from '@radix-ui/react-dialog';\n"
    );
    const target = makeComponent({ component_id: 'COMP_pkg', name: '@radix-ui/react-dialog' });
    const map = new Map<string, ArchitectureComponent>([['COMP_pkg', target]]);
    const conn = makeConnection({
      code_reference: { file: 'a.ts', symbol: '@radix-ui/react-dialog' },
    });
    const out = await verifyWrongEndpoint([conn], ctxFor({ componentById: map }));
    expect(out.defectCount).toBe(0);
  });

  it('Run 3 identifier symbol still uses \\b — substring of larger word does NOT match', async () => {
    // File contains `foobar` only; symbol `foo` should NOT match (false-positive
    // resistance for plain identifiers — keeps the safety the original regex provided).
    fs.writeFileSync(path.join(workDir, 'a.ts'), 'const x = foobar;\n');
    const map = new Map<string, ArchitectureComponent>();
    const conn = makeConnection({ code_reference: { file: 'a.ts', symbol: 'foo' } });
    const out = await verifyWrongEndpoint([conn], ctxFor({ componentById: map }));
    expect(out.defectCount).toBe(1);
  });

  it('accepts a template fetch whose dynamic suffix follows the canonical endpoint', async () => {
    fs.writeFileSync(path.join(workDir, 'a.ts'), 'fetch(`/api/search${search}`);\n');
    const out = await verifyWrongEndpoint([
      makeConnection({ code_reference: { file: 'a.ts', symbol: "fetch('/api/search')" } }),
    ], ctxFor());
    expect(out.defectCount).toBe(0);
  });

  it('accepts template paths with slashes only before a dynamic suffix', async () => {
    fs.writeFileSync(path.join(workDir, 'a.ts'), 'fetch(`/api/graph/${id}`);\n');
    const out = await verifyWrongEndpoint([
      makeConnection({ code_reference: { file: 'a.ts', symbol: "fetch('/api/graph')" } }),
    ], ctxFor());
    expect(out.defectCount).toBe(0);
  });

  it('accepts a fetch endpoint when the call has options', async () => {
    fs.writeFileSync(path.join(workDir, 'a.ts'), "fetch('/api/contact', { method: 'POST' });\n");
    const out = await verifyWrongEndpoint([
      makeConnection({ code_reference: { file: 'a.ts', symbol: "fetch('/api/contact')" } }),
    ], ctxFor());
    expect(out.defectCount).toBe(0);
  });

  it('accepts a double-quoted fetch endpoint', async () => {
    fs.writeFileSync(path.join(workDir, 'a.ts'), 'fetch("/api/settings/search-preferences");\n');
    const out = await verifyWrongEndpoint([
      makeConnection({ code_reference: { file: 'a.ts', symbol: "fetch('/api/settings/search-preferences')" } }),
    ], ctxFor());
    expect(out.defectCount).toBe(0);
  });

  it('accepts scanner-recognized fetch wrappers', async () => {
    fs.writeFileSync(path.join(workDir, 'a.ts'), [
      "fetchWithTimeout('/api/timeout');",
      "apiFetch('/api/client');",
      "fetchJSON('/api/json');",
      "fetcher('/api/resource');",
    ].join('\n'));
    const out = await verifyWrongEndpoint([
      makeConnection({ code_reference: { file: 'a.ts', symbol: "fetch('/api/timeout')" } }),
      makeConnection({ code_reference: { file: 'a.ts', symbol: "fetch('/api/client')" } }),
      makeConnection({ code_reference: { file: 'a.ts', symbol: "fetch('/api/json')" } }),
      makeConnection({ code_reference: { file: 'a.ts', symbol: "fetch('/api/resource')" } }),
    ], ctxFor());
    expect(out.defectCount).toBe(0);
  });

  it('does not accept a longer API path with the same prefix', async () => {
    fs.writeFileSync(path.join(workDir, 'a.ts'), "fetch('/api/contact-form');\n");
    const out = await verifyWrongEndpoint([
      makeConnection({ code_reference: { file: 'a.ts', symbol: "fetch('/api/contact')" } }),
    ], ctxFor());
    expect(out.defectCount).toBe(1);
  });

  it('does not accept a static slash suffix after the canonical endpoint', async () => {
    fs.writeFileSync(path.join(workDir, 'a.ts'), "fetch('/api/graph/details');\n");
    const out = await verifyWrongEndpoint([
      makeConnection({ code_reference: { file: 'a.ts', symbol: "fetch('/api/graph')" } }),
    ], ctxFor());
    expect(out.defectCount).toBe(1);
  });
});

// ============================================================================
// V4 — STALE_REFERENCE
// ============================================================================

describe('verifyStaleReference', () => {
  it('positive case: hash mismatch → defect', async () => {
    const file = path.join(workDir, 'src/foo.ts');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, 'current content');
    const recorded = crypto.createHash('sha256').update('OLD content').digest('hex');
    const hashes: NavHashes = {
      version: '1.0',
      generatedAt: 0,
      projectPath: workDir,
      files: { 'src/foo.ts': { hash: recorded, lastScanned: 0, size: 0 } },
    };
    const out = await verifyStaleReference(['src/foo.ts'], ctxFor({ hashes }));
    expect(out.defectCount).toBe(1);
    expect(out.samples[0]!.reason).toContain('hash mismatch');
  });

  it('positive case: file deleted → defect', async () => {
    const recorded = crypto.createHash('sha256').update('was here').digest('hex');
    const hashes: NavHashes = {
      version: '1.0',
      generatedAt: 0,
      projectPath: workDir,
      files: { 'gone.ts': { hash: recorded, lastScanned: 0, size: 0 } },
    };
    const out = await verifyStaleReference(['gone.ts'], ctxFor({ hashes }));
    expect(out.defectCount).toBe(1);
  });

  it('negative case: hash matches → clean', async () => {
    const file = path.join(workDir, 'foo.ts');
    fs.writeFileSync(file, 'stable content');
    const recorded = crypto.createHash('sha256').update('stable content').digest('hex');
    const hashes: NavHashes = {
      version: '1.0',
      generatedAt: 0,
      projectPath: workDir,
      files: { 'foo.ts': { hash: recorded, lastScanned: 0, size: 0 } },
    };
    const out = await verifyStaleReference(['foo.ts'], ctxFor({ hashes }));
    expect(out.defectCount).toBe(0);
  });

  it('handles missing hashes.json (no defect)', async () => {
    const out = await verifyStaleReference(['x.ts'], ctxFor({ hashes: null }));
    expect(out.defectCount).toBe(0);
  });
});

// ============================================================================
// V5 — DEDUP_COLLISION
// ============================================================================

describe('verifyDedupCollision', () => {
  it('positive case: duplicate (type,name,primary-config) triple → defect', () => {
    const a = makeComponent({ component_id: 'COMP_1', type: 'npm', name: 'react', source: { detection_method: 'auto', config_files: ['package.json'], confidence: 1 } });
    const b = makeComponent({ component_id: 'COMP_2', type: 'npm', name: 'react', source: { detection_method: 'auto', config_files: ['package.json'], confidence: 1 } });
    const out = verifyDedupCollision([a, b]);
    expect(out.defectCount).toBe(1);
    expect(out.samples[0]!.reason).toContain('dedup-key collision');
  });

  it('negative case: same name, different type → clean', () => {
    const a = makeComponent({ component_id: 'COMP_1', type: 'npm', name: 'prisma' });
    const b = makeComponent({ component_id: 'COMP_2', type: 'database', name: 'prisma' });
    const out = verifyDedupCollision([a, b]);
    expect(out.defectCount).toBe(0);
  });

  it('negative case: same name + type, different file → clean', () => {
    const a = makeComponent({ component_id: 'COMP_1', source: { detection_method: 'auto', config_files: ['app/proxy.ts'], confidence: 1 } });
    const b = makeComponent({ component_id: 'COMP_2', source: { detection_method: 'auto', config_files: ['lib/proxy.ts'], confidence: 1 } });
    const out = verifyDedupCollision([a, b]);
    expect(out.defectCount).toBe(0);
  });
});

// ============================================================================
// V6 — MISSED_EDGE (LLM-judge)
// ============================================================================

describe('verifyMissedEdge', () => {
  it('CLI mode: returns llm_skipped=true with zero defects', () => {
    const out = verifyMissedEdge(['foo.ts'], [], ctxFor({ isMcpMode: false }));
    expect(out.llm_skipped).toBe(true);
    expect(out.defectCount).toBe(0);
  });

  it('MCP mode: returns structured llm_payload with recorded edges', () => {
    const conn = makeConnection({
      connection_id: 'CONN_abc',
      code_reference: { file: 'src/index.ts', symbol: 'doThing' },
    });
    const out = verifyMissedEdge(['src/index.ts'], [conn], ctxFor({ isMcpMode: true }));
    expect(out.llm_skipped).toBeUndefined();
    expect(out.llm_payload).toBeDefined();
    const payload = out.llm_payload as { files: Array<{ path: string; recorded_outgoing_edges: unknown[] }> };
    expect(payload.files[0]!.path).toBe('src/index.ts');
    expect(payload.files[0]!.recorded_outgoing_edges.length).toBe(1);
  });
});
