import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compile } from '@dbs/compiler';
import { fromEditor } from '@dbs/project-schema';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { giveawaySystem } from '../src/index';

// يشغّل المسابقة المولدة مع SQLite حقيقية في الذاكرة
const stub = `const ButtonStyle = { Success: 3 }, ComponentType = { ActionRow: 1, Button: 2 };
const MessageFlags = { Ephemeral: 64 };
`;
const runner = `import assert from 'node:assert';
import { startGiveaway, joinGiveaway, finishGiveaways } from './giveaways.js';
const out = [];
await startGiveaway({ send: async () => ({ channelId: 'c' }) }, 'prize', 1, 1);
const join = () => joinGiveaway({ customId: 'gw:1', user: { id: 'u' }, reply: async () => {} });
await join();
await join();
const real = Date.now;
Date.now = () => real() + 61000;
const client = { channels: { fetch: async () => ({ isSendable: () => true, send: async (m) => out.push(m) }) } };
await finishGiveaways(client);
await finishGiveaways(client);
assert.equal(out.length, 1);
assert.deepStrictEqual(out[0].allowedMentions.users, ['u']);
`;

describe('giveaway system', () => {
  it('draws one winner exactly once', () => {
    const result = compile(fromEditor(giveawaySystem()));
    if (!result.ok) throw new Error('compile failed');
    const dir = mkdtempSync(join(tmpdir(), 'dbs-'));
    try {
      for (const name of ['database', 'giveaways']) {
        const source = result.files[`src/${name}.ts`]!;
        const js = ts.transpileModule(source, { compilerOptions: { target: 9, module: 99 } });
        const code = js.outputText.replace(/^import .* from 'discord.js';$/m, stub);
        writeFileSync(join(dir, `${name}.js`), code);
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
