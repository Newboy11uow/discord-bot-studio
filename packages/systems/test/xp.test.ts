import { compile } from '@dbs/compiler';
import { fromEditor } from '@dbs/project-schema';
import { describe, expect, it } from 'vitest';
import { xpSystem } from '../src/index';

describe('xp', () => {
  it('listens to messages without reading their content', () => {
    const result = compile(fromEditor(xpSystem()));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.files['src/handlers.ts']).toContain('onMessage');
    expect(result.files['src/index.ts']).toContain('"GuildMessages"');
    expect(result.files['src/index.ts']).not.toContain('MessageContent');
  });
});
