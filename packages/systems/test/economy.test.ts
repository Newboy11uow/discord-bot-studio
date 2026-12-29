import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compile } from '@dbs/compiler';
import { fromEditor } from '@dbs/project-schema';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { economySystem } from '../src/index';

// يشغّل ملفي الاقتصاد وقاعدة البيانات المولدين مع SQLite حقيقية في الذاكرة
const runner = `import assert from 'node:assert';
import { claimDaily, pay } from './economy.js';
import { read } from './database.js';
const user = (id) => ({ id, user: { bot: false }, guild: { id: 'g' } });
const a = user('a'), b = user('b');
const coins = async (m) => Number(await read(m, 'member', 'coins'));
const send = async () => {};
// طلبان متزامنان لا يمنحان المكافأة مرتين
await Promise.all([claimDaily({ member: a, send }, 100), claimDaily({ member: a, send }, 100)]);
assert.equal(await coins(a), 100);
assert.equal(await pay({ member: a, target: b, amount: 101, send }), false);
assert.equal(await pay({ member: a, target: a, amount: 1, send }), false);
assert.equal(await pay({ member: a, target: b, amount: -5, send }), false);
assert.equal(await pay({ member: a, target: b, amount: 40, send }), true);
assert.deepStrictEqual([await coins(a), await coins(b)], [60, 40]);
`;

describe('economy system', () => {
  it('never pays twice a day or overdraws', () => {
    const result = compile(fromEditor(economySystem()));
    if (!result.ok) throw new Error('compile failed');
    const dir = mkdtempSync(join(tmpdir(), 'dbs-'));
    try {
      for (const name of ['database', 'economy']) {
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
