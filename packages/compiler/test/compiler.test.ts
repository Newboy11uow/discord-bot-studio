import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { registry } from '@dbs/block-registry';
import { emptyProject, type Project } from '@dbs/project-schema';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { compile, emitters } from '../src/index';

// سلسلة واحدة تمر بكل أنواع القطع
function sample(): Project {
  // «أوقف التدفق» لا يقبل قطعة بعده، فيأتي آخر السلسلة
  const actions = registry
    .types()
    .filter((t) => registry.get(t)!.category !== 'event')
    .sort((x, y) => Number(x === 'control_stop') - Number(y === 'control_stop'));
  const ids = ['event_command', ...actions];
  return {
    ...emptyProject(),
    nodes: [...ids, 'function_def'].map((type) => ({ id: type, type, version: 1, fields: {} })),
    connections: ids.slice(1).map((to, i) => ({ from: ids[i]!, to, slot: 'next' as const })),
  };
}

// يزيد العدّاد ثم يختار مساراً حسب قيمته
function counter(): Project {
  const node = (id: string, type: string, fields: Record<string, string> = {}) => ({
    id,
    type,
    version: 1,
    fields,
  });
  return {
    ...emptyProject(),
    nodes: [
      node('e', 'event_command'),
      node('a', 'var_add'),
      node('c', 'condition_var', { OP: 'gt', VALUE: '2' }),
      node('big', 'action_send_message', { TEXT: 'big {member.count}' }),
      node('l', 'event_command', { NAME: 'list' }),
      node('add', 'list_add'),
      node('call', 'function_call'),
      node('def', 'function_def'),
      node('each', 'list_each'),
      node('show', 'action_send_message', { TEXT: '- {item}' }),
      node('small', 'action_send_message', { TEXT: 'small' }),
    ],
    connections: [
      { from: 'e', to: 'a', slot: 'next' },
      { from: 'a', to: 'c', slot: 'next' },
      { from: 'c', to: 'big', slot: 'then' },
      { from: 'c', to: 'small', slot: 'else' },
      { from: 'l', to: 'add', slot: 'next' },
      { from: 'add', to: 'call', slot: 'next' },
      { from: 'def', to: 'each', slot: 'next' },
      { from: 'each', to: 'show', slot: 'then' },
    ],
  };
}

const runner = `import assert from 'node:assert';
import { commands } from './dist/handlers.js';
const sent = [];
const ctx = { member: { id: 'm', guild: { id: 'g' } }, send: async (m) => sent.push(m.content) };
for (let i = 0; i < 3; i++) await commands.hello(ctx);
for (let i = 0; i < 2; i++) await commands.list(ctx);
assert.deepStrictEqual(sent, ['small', 'small', 'big 3', '- a', '- a', '- a']);
`;

describe('compiler', () => {
  it('has an emitter for every action block', () => {
    for (const type of registry.types()) {
      if (registry.get(type)!.category !== 'event') expect(emitters[type]).toBeDefined();
    }
  });

  it('matches the golden output and rejects loose blocks', () => {
    const result = compile(sample());
    expect(result.ok).toBe(true);
    expect(result.ok && result.files['src/handlers.ts']).toMatchSnapshot();
    expect(compile({ ...sample(), connections: [] }).ok).toBe(false);
  });

  it('unzips to a project that builds and takes both branches', () => {
    const result = compile(counter());
    if (!result.ok) throw new Error('compile failed');
    const zip = zipSync(
      Object.fromEntries(Object.entries(result.files).map(([p, c]) => [p, strToU8(c)])),
    );
    const out = join(dirname(fileURLToPath(import.meta.url)), '../.tmp-gen');
    for (const [path, data] of Object.entries(unzipSync(zip))) {
      mkdirSync(dirname(join(out, path)), { recursive: true });
      writeFileSync(join(out, path), strFromU8(data));
    }
    const tsc = createRequire(import.meta.url).resolve('typescript/bin/tsc');
    try {
      execFileSync(process.execPath, [tsc, '-p', out], { stdio: 'inherit' });
      writeFileSync(join(out, 'run.mjs'), runner);
      execFileSync(process.execPath, ['run.mjs'], {
        cwd: out,
        env: { ...process.env, DB_PATH: ':memory:' },
        stdio: 'inherit',
      });
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  }, 60_000);
});
