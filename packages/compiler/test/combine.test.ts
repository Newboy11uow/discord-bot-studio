import { emptyProject } from '@dbs/project-schema';
import { describe, expect, it } from 'vitest';
import { compile } from '../src/index';

const code = (fields: Record<string, string>) => {
  const result = compile({
    ...emptyProject(),
    nodes: [
      { id: 'e', type: 'event_command', version: 1, fields: {} },
      { id: 'c', type: 'condition_combine', version: 1, fields },
    ],
    connections: [{ from: 'e', to: 'c', slot: 'next' }],
  });
  return result.ok ? result.files['src/handlers.ts']! : '';
};

describe('combined conditions', () => {
  it('joins two checks with and / or', () => {
    expect(code({})).toContain('!ctx.member.user.bot && ctx.member.permissions.has("ManageGuild")');
    expect(code({ A: 'BOT', JOIN: 'OR', B: 'Administrator' })).toContain(
      'ctx.member.user.bot || ctx.member.permissions.has("Administrator")',
    );
    expect(code({ B: 'anything' })).toBe('');
  });
});
