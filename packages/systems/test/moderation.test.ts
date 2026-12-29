import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compile } from '@dbs/compiler';
import { fromEditor } from '@dbs/project-schema';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { moderationSystem } from '../src/index';

const runner = `import assert from 'node:assert';
import { moderate } from './moderation.mjs';
let kicked = 0;
const run = (has, rank) => moderate({
  member: { id: 'mod', guild: { ownerId: 'o' }, permissions: { has: () => has },
    roles: { highest: { comparePositionTo: () => rank } } },
  target: { id: 't', roles: {}, kickable: true, kick: async () => kicked++ },
  send: async () => {},
}, 'kick', 0);
assert.equal(await run(false, 1), false);
assert.equal(await run(true, 0), false);
assert.equal(kicked, 0);
assert.equal(await run(true, 1), true);
assert.equal(kicked, 1);
`;

describe('moderation system', () => {
  it('enforces permission and role order', () => {
    const result = compile(fromEditor(moderationSystem()));
    if (!result.ok) throw new Error('compile failed');
    const source = result.files['src/moderation.ts']!;
    const dir = mkdtempSync(join(tmpdir(), 'dbs-'));
    try {
      const js = ts.transpileModule(source, { compilerOptions: { target: 9, module: 99 } });
      writeFileSync(join(dir, 'moderation.mjs'), js.outputText);
      writeFileSync(join(dir, 'run.mjs'), runner);
      expect(() => execFileSync(process.execPath, [join(dir, 'run.mjs')])).not.toThrow();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
