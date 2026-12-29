import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compile } from '@dbs/compiler';
import { fromEditor } from '@dbs/project-schema';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { statsSystem } from '../src/index';

// يشغّل ملف الإحصاءات المولد ببديل لـ Discord
const stub = `const ChannelType = { GuildVoice: 2 }, PermissionFlagsBits = { Connect: 'Connect' };
`;
const runner = `import assert from 'node:assert';
import { updateStats } from './stats.js';
const made = [];
const guild = { id: 'g', memberCount: 5, roles: { everyone: { id: 'g' } },
  channels: { cache: { find: () => undefined }, create: async (o) => made.push(o) } };
await updateStats(guild, 'M');
await updateStats(guild, 'M');
assert.equal(made.length, 1);
assert.equal(made[0].name, 'M: 5');
assert.deepStrictEqual(made[0].permissionOverwrites[0].deny, ['Connect']);
process.exit(0);
`;

describe('server stats', () => {
  it('creates a locked channel and throttles renames', () => {
    const result = compile(fromEditor(statsSystem()));
    if (!result.ok) throw new Error('compile failed');
    const dir = mkdtempSync(join(tmpdir(), 'dbs-'));
    try {
      for (const name of ['stats']) {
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
