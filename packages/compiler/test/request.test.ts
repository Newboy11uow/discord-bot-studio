import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { emptyProject } from '@dbs/project-schema';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { compile } from '../src/index';

const project = (fields: Record<string, string>) => ({
  ...emptyProject(),
  nodes: [
    { id: 'e', type: 'event_command', version: 1, fields: {} },
    { id: 'h', type: 'action_http', version: 1, fields },
  ],
  connections: [{ from: 'e', to: 'h', slot: 'next' as const }],
});

const runner = `import assert from 'node:assert';
import { isPublic, request } from './request.js';
for (const a of ['127.0.0.1', '10.1.2.3', '192.168.1.1', '169.254.169.254', '::1', 'fd00::1', '::ffff:127.0.0.1'])
  assert.equal(isPublic(a), false, a);
assert.equal(isPublic('8.8.8.8'), true);
console.error = () => {};
for (const url of ['https://127.0.0.1/', 'https://[::1]/', 'https://localhost/', 'http://example.com/'])
  assert.equal((await request('GET', url)).ok, false, url);
`;

describe('http requests', () => {
  it('refuses http and unrelated secrets', () => {
    expect(compile(project({ URL: 'http://example.com' })).ok).toBe(false);
    expect(compile(project({ SECRET: 'DISCORD_TOKEN' })).ok).toBe(false);
    expect(compile(project({ SECRET: 'HTTP_SECRET_API' })).ok).toBe(true);
  });

  it('blocks internal addresses', () => {
    const result = compile(project({}));
    if (!result.ok) throw new Error('compile failed');
    const dir = mkdtempSync(join(tmpdir(), 'dbs-'));
    try {
      const source = result.files['src/request.ts']!;
      const js = ts.transpileModule(source, { compilerOptions: { target: 9, module: 99 } });
      writeFileSync(join(dir, 'request.js'), js.outputText);
      writeFileSync(join(dir, 'package.json'), '{"type":"module"}');
      writeFileSync(join(dir, 'run.js'), runner);
      expect(() => execFileSync(process.execPath, ['run.js'], { cwd: dir })).not.toThrow();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
