import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { spawn, type ChildProcess } from 'node:child_process';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as ts from 'typescript';
import {
  acquireScanLease,
  LOCK_TTL_MS,
  readScanLease,
  type ScanLease,
  type ScanLeaseRecord,
} from '../../freshness/scan-lock.js';
import { scanLockPath } from '../../freshness/paths.js';

let root: string;
let leases: ScanLease[];
let children: ChildProcess[];

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'nv-lock-'));
  fs.mkdirSync(path.join(root, '.navgator'), { recursive: true });
  leases = [];
  children = [];
});

afterEach(() => {
  vi.useRealTimers();
  for (const lease of leases) lease.release();
  for (const child of children) child.kill('SIGKILL');
  fs.rmSync(root, { recursive: true, force: true });
});

function acquire(options: Parameters<typeof acquireScanLease>[2] = {}): ScanLease {
  const result = acquireScanLease(scanLockPath(root), 'test', options);
  expect(result.ok).toBe(true);
  if (!result.ok) throw new Error(result.message);
  leases.push(result.lease);
  return result.lease;
}

function transpiledScanLockModule(targetRoot: string): string {
  const sourcePath = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    '..',
    '..',
    'scan-lock.ts',
  );
  const modulePath = path.join(targetRoot, `scan-lock-under-test-${crypto.randomUUID()}.mjs`);
  const transpiled = ts.transpileModule(fs.readFileSync(sourcePath, 'utf-8'), {
    compilerOptions: {
      module: ts.ModuleKind.ES2022,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  fs.writeFileSync(modulePath, transpiled);
  return modulePath;
}

describe('owner-safe scan lease', () => {
  it('uses the single canonical .navgator/scan.lock path', () => {
    const lease = acquire({ startHeartbeat: false });
    expect(lease.lockPath).toBe(path.join(root, '.navgator', 'scan.lock'));
    expect(fs.existsSync(lease.lockPath)).toBe(true);
    expect(readScanLease(lease.lockPath)?.token).toBe(lease.token);
    expect(readScanLease(lease.lockPath)?.owner_fingerprint).toBeTruthy();
    expect(fs.readdirSync(path.dirname(lease.lockPath))).toEqual(['scan.lock']);
  });

  it('uses O_EXCL semantics and refuses a second live owner', () => {
    acquire({ startHeartbeat: false });
    const second = acquireScanLease(scanLockPath(root), 'second', { startHeartbeat: false });
    expect(second.ok).toBe(false);
    if (!second.ok) {
      expect(second.retryable).toBe(true);
      expect(second.message).toContain('Scan already in progress');
    }
  });

  it('distinguishes an operational publish failure from retryable contention', () => {
    const result = acquireScanLease(scanLockPath(root), 'test', {
      startHeartbeat: false,
      publishLease: () => {
        const error = new Error('hard links unavailable') as NodeJS.ErrnoException;
        error.code = 'EPERM';
        throw error;
      },
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.retryable).toBe(false);
      expect(result.message).toContain('hard links unavailable');
    }
  });

  it('reports an operational dead-lease reclaim failure as nonretryable', () => {
    const lockPath = scanLockPath(root);
    const dead: ScanLeaseRecord = {
      version: 1,
      pid: Number.MAX_SAFE_INTEGER,
      token: 'dead-owner',
      started_at: Date.now() - LOCK_TTL_MS,
      heartbeat_at: Date.now() - LOCK_TTL_MS,
      scan_type: 'dead',
    };
    fs.writeFileSync(lockPath, JSON.stringify(dead));

    const result = acquireScanLease(lockPath, 'contender', {
      startHeartbeat: false,
      isPidAlive: () => false,
      reclaimUnlink: () => {
        const error = new Error('permission denied') as NodeJS.ErrnoException;
        error.code = 'EPERM';
        throw error;
      },
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.retryable).toBe(false);
      expect(result.message).toContain('Could not reclaim scan lease');
      expect(result.message).toContain('permission denied');
    }
    expect(readScanLease(lockPath)?.token).toBe('dead-owner');
  });

  it('does not steal a fresh lock file before its owner finishes initialization', () => {
    const lockPath = scanLockPath(root);
    fs.writeFileSync(lockPath, '');
    const result = acquireScanLease(lockPath, 'contender', {
      ttlMs: 3000,
      startHeartbeat: false,
    });
    expect(result.ok).toBe(false);
    expect(fs.existsSync(lockPath)).toBe(true);
  });

  it('recovers an unreadable lock only after its stale grace period', () => {
    const lockPath = scanLockPath(root);
    fs.writeFileSync(lockPath, '{partial');
    const stale = new Date(Date.now() - 5000);
    fs.utimesSync(lockPath, stale, stale);
    const lease = acquire({ ttlMs: 3000, startHeartbeat: false });
    expect(lease.token).toBeTruthy();
  });

  it('refreshes heartbeat under fake time so a long scan remains live', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-07-09T19:00:00Z'));
    const lease = acquire({ ttlMs: 3000, heartbeatIntervalMs: 1000 });
    const before = readScanLease(lease.lockPath);
    vi.advanceTimersByTime(1000);
    const after = readScanLease(lease.lockPath);
    expect(after?.heartbeat_at).toBe((before?.heartbeat_at ?? 0) + 1000);
    expect(fs.readdirSync(path.dirname(lease.lockPath))).toEqual(['scan.lock']);

    const contender = acquireScanLease(lease.lockPath, 'contender', {
      ttlMs: 3000,
      startHeartbeat: false,
    });
    expect(contender.ok).toBe(false);
  });

  it('does not reclaim an expired heartbeat while its fingerprint-verified owner PID is still live', () => {
    // SIGSTOP / debugger / suspended-laptop protection: heartbeat age never
    // fences an owner whose process-start fingerprint proves it IS the owner.
    const lockPath = scanLockPath(root);
    const staleAt = Date.now() - LOCK_TTL_MS - 1;
    const stale: ScanLeaseRecord = {
      version: 1,
      pid: process.pid,
      token: 'stale-owner',
      started_at: staleAt,
      heartbeat_at: staleAt,
      scan_type: 'full',
      owner_fingerprint: 'boot-a:start-owner',
    };
    fs.writeFileSync(lockPath, JSON.stringify(stale));
    const result = acquireScanLease(lockPath, 'contender', {
      startHeartbeat: false,
      isPidAlive: () => true,
      getProcessFingerprint: () => 'boot-a:start-owner',
      ownerFingerprint: 'boot-a:start-owner',
    });
    expect(result.ok).toBe(false);
    expect(readScanLease(lockPath)?.token).toBe('stale-owner');
  });

  it('does not reclaim a fresh-heartbeat fingerprintless record while its PID is live', () => {
    const lockPath = scanLockPath(root);
    const stale: ScanLeaseRecord = {
      version: 1,
      pid: process.pid,
      token: 'fingerprintless-owner',
      started_at: Date.now(),
      heartbeat_at: Date.now(),
      scan_type: 'full',
    };
    fs.writeFileSync(lockPath, JSON.stringify(stale));
    const result = acquireScanLease(lockPath, 'contender', {
      startHeartbeat: false,
      getProcessFingerprint: () => null,
    });
    expect(result.ok).toBe(false);
    expect(readScanLease(lockPath)?.token).toBe('fingerprintless-owner');
  });

  it('reclaims a hostile shipped lock naming a live unrelated PID (SEC-011)', () => {
    // A cloned or scan-remote'd repo can ship .navgator/scan.lock verbatim.
    // pid 1 is always alive (EPERM counts as alive), the record carries no
    // fingerprint, and its heartbeat is from clone time — before the fence,
    // this wedged every future scan of the tree.
    const lockPath = scanLockPath(root);
    fs.writeFileSync(
      lockPath,
      JSON.stringify({
        version: 1,
        pid: 1,
        token: 'x',
        started_at: 0,
        heartbeat_at: 0,
        scan_type: 'scan',
      } satisfies ScanLeaseRecord),
    );
    const lease = acquire({ startHeartbeat: false });
    expect(lease.token).not.toBe('x');
  });

  it('reclaims a fingerprintless record whose heartbeat is future-dated beyond the TTL', () => {
    // An attacker who cannot predict scan time may forge a far-future
    // heartbeat instead; a real owner can never be ahead of now by the TTL.
    const lockPath = scanLockPath(root);
    const forged: ScanLeaseRecord = {
      version: 1,
      pid: process.pid,
      token: 'forged-future',
      started_at: Date.now(),
      heartbeat_at: Date.now() + LOCK_TTL_MS * 10,
      scan_type: 'scan',
    };
    fs.writeFileSync(lockPath, JSON.stringify(forged));
    const lease = acquire({ startHeartbeat: false, getProcessFingerprint: () => null });
    expect(lease.token).not.toBe('forged-future');
  });

  it('recovers a valid lease after its owner PID is dead', () => {
    const lockPath = scanLockPath(root);
    const staleAt = Date.now() - LOCK_TTL_MS - 1;
    const stale: ScanLeaseRecord = {
      version: 1,
      pid: 12345,
      token: 'dead-owner',
      started_at: staleAt,
      heartbeat_at: staleAt,
      scan_type: 'full',
    };
    fs.writeFileSync(lockPath, JSON.stringify(stale));
    const lease = acquire({ startHeartbeat: false, isPidAlive: () => false });
    expect(lease.token).not.toBe('dead-owner');
  });

  it('recovers a live recycled PID when the process-start fingerprint changed', () => {
    const lockPath = scanLockPath(root);
    const stale: ScanLeaseRecord = {
      version: 1,
      pid: process.pid,
      token: 'prior-process',
      started_at: Date.now() - LOCK_TTL_MS,
      heartbeat_at: Date.now() - LOCK_TTL_MS,
      scan_type: 'full',
      owner_fingerprint: 'boot-a:start-old',
    };
    fs.writeFileSync(lockPath, JSON.stringify(stale));
    const lease = acquire({
      startHeartbeat: false,
      isPidAlive: () => true,
      getProcessFingerprint: () => 'boot-a:start-new',
      ownerFingerprint: 'boot-a:start-new',
    });
    expect(lease.token).not.toBe('prior-process');
  });

  it('release is token-safe and cannot remove a replacement owner', () => {
    const lease = acquire({ startHeartbeat: false });
    const replacement: ScanLeaseRecord = {
      version: 1,
      pid: process.pid,
      token: 'replacement-owner',
      started_at: Date.now(),
      heartbeat_at: Date.now(),
      scan_type: 'replacement',
    };
    fs.writeFileSync(lease.lockPath, JSON.stringify(replacement));
    lease.release();
    expect(readScanLease(lease.lockPath)?.token).toBe('replacement-owner');
  });

  it('keeps ownership and retries after a transient release unlink failure', async () => {
    let attempts = 0;
    const lease = acquire({
      heartbeatIntervalMs: 5,
      releaseRetryMs: 1,
      releaseUnlink: (lockPath) => {
        attempts += 1;
        if (attempts === 1) throw new Error('transient EPERM');
        fs.unlinkSync(lockPath);
      },
    });

    lease.release();
    expect(fs.existsSync(lease.lockPath)).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(attempts).toBeGreaterThanOrEqual(2);
    expect(fs.existsSync(lease.lockPath)).toBe(false);
  });

  it('observes a live lease held by another process', async () => {
    const lockPath = scanLockPath(root);
    const script = `
      const fs = require('node:fs');
      const path = require('node:path');
      const lockPath = process.argv[1];
      fs.mkdirSync(path.dirname(lockPath), { recursive: true });
      const now = Date.now();
      const fd = fs.openSync(lockPath, 'wx');
      fs.writeFileSync(fd, JSON.stringify({
        version: 1, pid: process.pid, token: 'child-owner',
        started_at: now, heartbeat_at: now, scan_type: 'child'
      }));
      fs.closeSync(fd);
      process.stdout.write('ready\\n');
      setInterval(() => {}, 1000);
    `;
    const child = spawn(process.execPath, ['-e', script, lockPath], {
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    children.push(child);
    await new Promise<void>((resolve, reject) => {
      child.stdout.once('data', () => resolve());
      child.once('error', reject);
      child.once('exit', (code) => {
        if (code !== null) reject(new Error(`lease child exited ${code}`));
      });
    });

    const result = acquireScanLease(lockPath, 'parent', { startHeartbeat: false });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toContain(`pid ${child.pid}`);
  });

  it('classifies every high-fanout gate handoff loser as retryable contention', async () => {
    const lockPath = scanLockPath(root);
    const held = acquire({ startHeartbeat: false });
    const modulePath = transpiledScanLockModule(root);
    const barrier = path.join(root, 'start-gate-fanout');
    const workerCount = 40;
    // Each child reports through its OWN FILE, not stdout.
    //
    // This test has been patched twice for the same failure — `31c2369` moved
    // the child from process.stdout.write to fs.writeSync, and `f4b9ff0` bought
    // timeout headroom — and both symptoms ("Unexpected end of JSON input" plus
    // a timeout) returned on a 2-core CI runner. A pipe is the wrong channel
    // here: with 40 children writing as they exit, the parent can observe exit
    // code 0 with empty or partial stdout, because fs.writeSync may short-write
    // to a pipe and its return value was ignored. Buying more headroom would
    // not fix that; it only lowers the odds.
    //
    // A file removes the failure class instead of narrowing it. The child writes
    // to a temp path and renames, so the parent either sees a complete document
    // or no file at all — never a truncated one.
    const resultDir = path.join(root, 'fanout-results');
    fs.mkdirSync(resultDir, { recursive: true });
    const runner = `
      import fs from 'node:fs';
      import { acquireScanLease } from ${JSON.stringify(pathToFileURL(modulePath).href)};
      const [lockPath, barrier, resultPath] = process.argv.slice(1);
      while (!fs.existsSync(barrier)) {
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      const result = acquireScanLease(lockPath, 'fanout', {
        startHeartbeat: false,
        criticalSectionDelayMs: 2,
        gateWaitMs: 5000,
        gatePollMs: 1,
      });
      if (result.ok) result.lease.release();
      const payload = JSON.stringify(result.ok
        ? { ok: true }
        : { ok: false, retryable: result.retryable, message: result.message });
      fs.writeFileSync(resultPath + '.tmp', payload);
      fs.renameSync(resultPath + '.tmp', resultPath);
    `;
    const pending = Array.from({ length: workerCount }, (_unused, index) => {
      const resultPath = path.join(resultDir, `worker-${index}.json`);
      const child = spawn(
        process.execPath,
        ['--input-type=module', '-e', runner, lockPath, barrier, resultPath],
        { stdio: ['ignore', 'ignore', 'pipe'] },
      );
      children.push(child);
      let stderr = '';
      child.stderr.on('data', (chunk) => { stderr += String(chunk); });
      return new Promise<{ ok: boolean; retryable?: boolean; message?: string }>((resolve, reject) => {
        child.once('error', reject);
        child.once('exit', (code) => {
          if (code !== 0) {
            reject(new Error(`fanout child ${index} exited ${code}: ${stderr}`));
            return;
          }
          if (!fs.existsSync(resultPath)) {
            reject(new Error(
              `fanout child ${index} exited 0 without writing ${resultPath}: ${stderr}`,
            ));
            return;
          }
          resolve(JSON.parse(fs.readFileSync(resultPath, 'utf8')) as {
            ok: boolean;
            retryable?: boolean;
            message?: string;
          });
        });
      });
    });
    fs.writeFileSync(barrier, 'go');
    const results = await Promise.all(pending);

    expect(
      results.filter((result) => result.ok || result.retryable !== true),
      JSON.stringify(results),
    ).toEqual([]);
    expect(results.every((result) => result.message?.includes('Scan already in progress'))).toBe(true);
    expect(readScanLease(lockPath)?.token).toBe(held.token);
    // 40 Node startups on a 2-core runner, while vitest's fork pool runs other
    // test files alongside this one. The result-file change above fixes the
    // truncation failure; this covers the separate startup-cost timeout that
    // fired with it.
  }, 180_000);

  it('classifies a contention-timeout on the acquisition gate as retryable, not operational', () => {
    // Deterministic companion to the high-fanout test above. That test proves
    // the fix under real 40-process scheduling; this proves the classification
    // itself without depending on any process race, so the assertion holds
    // even on a runner with zero contention noise.
    //
    // Plant a live acquisition-gate record that this test process itself owns
    // (a real, live PID), so `acquireScanLease` is forced through the
    // busy-gate timeout branch every iteration instead of ever winning the
    // gate. Meanwhile a real, live scan lease is held at `lockPath` for the
    // whole test, so the contention message this produces is truthful.
    const lockPath = scanLockPath(root);
    const held = acquire({ startHeartbeat: false });

    const gatePath = `${lockPath}.acquire`;
    const now = Date.now();
    fs.writeFileSync(gatePath, JSON.stringify({
      version: 1,
      pid: process.pid,
      token: 'permanently-held-gate',
      started_at: now,
      heartbeat_at: now,
      scan_type: 'acquisition-gate',
    }));

    const result = acquireScanLease(lockPath, 'contender', {
      startHeartbeat: false,
      gateWaitMs: 20,
      gatePollMs: 5,
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.retryable).toBe(true);
      expect(result.message).toContain('Scan already in progress');
      expect(result.message).toContain(`pid ${process.pid}`);
    }
    expect(readScanLease(lockPath)?.token).toBe(held.token);

    fs.unlinkSync(gatePath);
  });

  it('returns retryable contention before its deadline when a live gate-recovery claimant is stuck', () => {
    // A dead gate whose recovery claim is held by a live, fingerprint-verified
    // claimant that never finishes (SIGSTOP, debugger, blocked event loop).
    // Verified owners are never fenced on heartbeat age, so the claim stays
    // unreclaimable forever; acquisition must still honor its own deadline.
    const lockPath = scanLockPath(root);
    const gatePath = `${lockPath}.acquire`;
    const DEAD_PID = 999_001;
    const STUCK_PID = 999_002;
    const deadGateToken = 'dead-gate-generation';
    const t0 = Date.now();
    fs.writeFileSync(gatePath, JSON.stringify({
      version: 1,
      pid: DEAD_PID,
      token: deadGateToken,
      started_at: t0,
      heartbeat_at: t0,
      scan_type: 'acquisition-gate',
      owner_fingerprint: `fp-${DEAD_PID}`,
    }));
    fs.writeFileSync(`${gatePath}.recover.${deadGateToken}`, JSON.stringify({
      version: 1,
      pid: STUCK_PID,
      token: 'stuck-recovery-claim',
      started_at: t0 - 10 * 60_000,
      heartbeat_at: t0 - 10 * 60_000,
      scan_type: 'acquisition-gate-recovery',
      owner_fingerprint: `fp-${STUCK_PID}`,
    }));

    // Turn a hang into a failure: a loop that ignores its deadline keeps
    // calling now() long after the 30ms budget would have expired.
    let nowCalls = 0;
    const guardedNow = (): number => {
      nowCalls += 1;
      if (nowCalls > 20_000) throw new Error('acquisition looped past its deadline');
      return Date.now();
    };

    const started = Date.now();
    const result = acquireScanLease(lockPath, 'contender', {
      startHeartbeat: false,
      gateWaitMs: 30,
      gatePollMs: 1,
      now: guardedNow,
      isPidAlive: (pid) => pid !== DEAD_PID,
      getProcessFingerprint: (pid) => `fp-${pid}`,
    });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.retryable).toBe(true);
    expect(Date.now() - started).toBeLessThan(2000);
    // The stuck claimant's generation is untouched: no second successor.
    expect(readScanLease(gatePath)?.token).toBe(deadGateToken);
  });

  it('allows exactly one winner when two processes reclaim the same dead lease', async () => {
    const lockPath = scanLockPath(root);
    const dead: ScanLeaseRecord = {
      version: 1,
      pid: Number.MAX_SAFE_INTEGER,
      token: 'dead-generation',
      started_at: Date.now() - LOCK_TTL_MS,
      heartbeat_at: Date.now() - LOCK_TTL_MS,
      scan_type: 'dead',
    };
    fs.writeFileSync(lockPath, JSON.stringify(dead));

    // Execute the current TypeScript source in independent Node processes.
    const modulePath = transpiledScanLockModule(root);

    const barrier = path.join(root, 'start-race');
    const runner = `
      import fs from 'node:fs';
      import { acquireScanLease } from ${JSON.stringify(pathToFileURL(modulePath).href)};
      const lockPath = process.argv[1];
      const barrier = process.argv[2];
      while (!fs.existsSync(barrier)) await new Promise((resolve) => setTimeout(resolve, 10));
      const result = acquireScanLease(lockPath, 'race', {
        startHeartbeat: false,
        criticalSectionDelayMs: 100,
        gateWaitMs: 2000,
        gatePollMs: 2,
      });
      if (!result.ok) {
        // fs.writeSync: process.exit(0) does not flush async pipe writes.
        fs.writeSync(1, JSON.stringify(result) + '\\n');
        process.exit(0);
      }
      fs.writeSync(1, JSON.stringify({ ok: true, token: result.lease.token }) + '\\n');
      await new Promise((resolve) => setTimeout(resolve, 250));
      result.lease.release();
    `;
    const runChild = (): Promise<{ ok: boolean; retryable?: boolean; token?: string }> => {
      const child = spawn(
        process.execPath,
        ['--input-type=module', '-e', runner, lockPath, barrier],
        { stdio: ['ignore', 'pipe', 'pipe'] },
      );
      children.push(child);
      let stdout = '';
      let stderr = '';
      child.stdout.on('data', (chunk) => { stdout += String(chunk); });
      child.stderr.on('data', (chunk) => { stderr += String(chunk); });
      return new Promise((resolve, reject) => {
        child.once('error', reject);
        child.once('exit', (code) => {
          if (code !== 0) {
            reject(new Error(`race child exited ${code}: ${stderr}`));
            return;
          }
          resolve(JSON.parse(stdout.trim()) as { ok: boolean; retryable?: boolean; token?: string });
        });
      });
    };

    const first = runChild();
    const second = runChild();
    fs.writeFileSync(barrier, 'go');
    const results = await Promise.all([first, second]);

    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(
      results.filter((result) => !result.ok && result.retryable),
      JSON.stringify(results),
    ).toHaveLength(1);
    expect(fs.existsSync(lockPath)).toBe(false);
    expect(fs.existsSync(`${lockPath}.acquire`)).toBe(false);
  }, 10_000);

  it('recovers an acquisition gate whose owner was killed', async () => {
    const lockPath = scanLockPath(root);
    const modulePath = transpiledScanLockModule(root);
    const runner = `
      import { acquireScanLease } from ${JSON.stringify(pathToFileURL(modulePath).href)};
      acquireScanLease(process.argv[1], 'killed-gate', {
        startHeartbeat: false,
        criticalSectionDelayMs: 10_000,
      });
    `;
    const child = spawn(
      process.execPath,
      ['--input-type=module', '-e', runner, lockPath],
      { stdio: ['ignore', 'pipe', 'pipe'] },
    );
    children.push(child);
    const gatePath = `${lockPath}.acquire`;
    const deadline = Date.now() + 3000;
    while (!fs.existsSync(gatePath) && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    expect(fs.existsSync(gatePath)).toBe(true);

    child.kill('SIGKILL');
    await new Promise<void>((resolve) => child.once('exit', () => resolve()));

    const recovered = acquireScanLease(lockPath, 'recovered', {
      startHeartbeat: false,
      gateWaitMs: 3000,
    });
    expect(recovered.ok).toBe(true);
    if (!recovered.ok) throw new Error(recovered.message);
    recovered.lease.release();
    expect(fs.existsSync(lockPath)).toBe(false);
    expect(fs.existsSync(gatePath)).toBe(false);
  }, 10_000);
});
