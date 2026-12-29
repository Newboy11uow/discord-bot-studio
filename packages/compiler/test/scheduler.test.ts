import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { emptyProject, type Project } from '@dbs/project-schema';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { compile } from '../src/index';

const job = (type: string): Project => ({
  ...emptyProject(),
  nodes: [
    { id: 'j', type: 'event_schedule', version: 1, fields: { MINUTES: 1 } },
    { id: 'a', type, version: 1, fields: {} },
  ],
  connections: [{ from: 'j', to: 'a', slot: 'next' }],
});

const runner = `import assert from 'node:assert';
import { tick } from './scheduler.js';
const me = { id: 'bot', guild: { id: 'g' } };
let runs = 0;
let now = 1000000;
Date.now = () => now;
const jobs = [{ id: 'j', every: 60000, handler: async () => {} }];
const step = async () => { await tick(jobs, me, async () => { runs++; }); await null; };
await step();
assert.equal(runs, 0);
now += 61000; await step();
await step();
assert.equal(runs, 1);
now += 61000; await step();
assert.equal(runs, 2);
`;

describe('scheduled jobs', () => {
  it('rejects blocks that need a member', () => {
    expect(compile(job('action_give_role')).ok).toBe(false);
    expect(compile(job('action_send_message')).ok).toBe(true);
  });

  it('runs once per interval', () => {
    const result = compile(job('action_send_message'));
    if (!result.ok) throw new Error('compile failed');
    const dir = mkdtempSync(join(tmpdir(), 'dbs-'));
    try {
      for (const name of ['database', 'scheduler']) {
        const source = result.files[`src/${name}.ts`]!;
        const js = ts.transpileModule(source, { compilerOptions: { target: 9, module: 99 } });
        writeFileSync(join(dir, `${name}.js`), js.outputText);
      }
      writeFileSync(join(dir, 'package.json'), '{"type":"module"}');
      writeFileSync(join(dir, 'run.js'), runner);
      const env = { ...process.env, DB_PATH: ':memory:' };
      expect(() => execFileSync(process.execPath, ['run.js'], { cwd: dir, env })).not.toThrow();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
