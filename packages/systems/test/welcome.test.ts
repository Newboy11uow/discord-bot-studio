import { compile } from '@dbs/compiler';
import { fromEditor } from '@dbs/project-schema';
import { describe, expect, it } from 'vitest';
import { welcomeSystem } from '../src/index';

describe('welcome system', () => {
  it('compiles join and leave flows from ordinary blocks', () => {
    const result = compile(fromEditor(welcomeSystem()));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const code = result.files['src/handlers.ts'];
    expect(code).toContain('ctx.member.user.username');
    expect(code).toContain('"goodbye"');
    expect(code).toContain('ctx.member.roles.add');
  });
});
