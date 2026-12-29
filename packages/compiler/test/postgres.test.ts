import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { emptyProject } from '@dbs/project-schema';
import ts from 'typescript';
import { describe, it } from 'vitest';
import { compile } from '../src/index';

const out = join(dirname(fileURLToPath(import.meta.url)), '../.tmp-pg');

function files() {
  const result = compile(
    {
      ...emptyProject(),
      nodes: [
        { id: 'e', type: 'event_command', version: 1, fields: {} },
        { id: 'a', type: 'var_add', version: 1, fields: {} },
      ],
      connections: [{ from: 'e', to: 'a', slot: 'next' }],
    },
    { database: 'postgres' },
  );
  if (!result.ok) throw new Error('compile failed');
  return result.files;
}

const runner = `import assert from 'node:assert';
import { add, read, transfer, write } from './database.js';
const user = (id) => ({ id, guild: { id: 'g' + Date.now() + process.pid } });
const a = user('a'), b = { id: 'b', guild: a.guild };
await Promise.all(Array.from({ length: 10 }, () => add(a, 'member', 'n', 1)));
assert.equal(await read(a, 'member', 'n'), '10');
await write(a, 'member', 'coins', '100');
const paid = await Promise.all([transfer(a, b, 80), transfer(a, b, 80)]);
assert.equal(paid.filter(Boolean).length, 1);
process.exit(0);
`;

describe('postgres export', () => {
  it('type-checks', () => {
    try {
      for (const [path, content] of Object.entries(files())) {
        mkdirSync(dirname(join(out, path)), { recursive: true });
        writeFileSync(join(out, path), content);
      }
      const tsc = createRequire(import.meta.url).resolve('typescript/bin/tsc');
      execFileSync(process.execPath, [tsc, '-p', out, '--noEmit'], { stdio: 'inherit' });
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  }, 60_000);

  // يعمل فقط عند توفر خادم حقيقي، كما في CI
  it.skipIf(!process.env.TEST_DATABASE_URL)(
    'stays consistent under concurrency',
    () => {
      try {
        mkdirSync(out, { recursive: true });
        const js = ts.transpileModule(files()['src/database.ts']!, {
          compilerOptions: { target: 9, module: 99 },
        });
        writeFileSync(join(out, 'database.js'), js.outputText);
        writeFileSync(join(out, 'package.json'), '{"type":"module"}');
        writeFileSync(join(out, 'run.js'), runner);
        const env = { ...process.env, DATABASE_URL: process.env.TEST_DATABASE_URL };
        execFileSync(process.execPath, ['run.js'], { cwd: out, env, stdio: 'inherit' });
      } finally {
        rmSync(out, { recursive: true, force: true });
      }
    },
    60_000,
  );
});
