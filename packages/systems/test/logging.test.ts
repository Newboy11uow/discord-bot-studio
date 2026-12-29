import { compile } from '@dbs/compiler';
import { fromEditor } from '@dbs/project-schema';
import { describe, expect, it } from 'vitest';
import { loggingSystem } from '../src/index';

describe('logging system', () => {
  it('compiles without the privileged message content intent', () => {
    const result = compile(fromEditor(loggingSystem()));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.files['src/index.ts']).toContain('"GuildMessages"');
    expect(result.files['src/index.ts']).not.toContain('MessageContent');
    expect(result.files['src/handlers.ts']).toContain('ctx.channelName');
  });
});
