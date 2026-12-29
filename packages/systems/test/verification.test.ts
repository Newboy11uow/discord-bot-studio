import { compile } from '@dbs/compiler';
import { fromEditor } from '@dbs/project-schema';
import { describe, expect, it } from 'vitest';
import { verificationSystem } from '../src/index';

describe('verification', () => {
  it('gives the role from a protected panel with private replies', () => {
    const result = compile(fromEditor(verificationSystem()));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.files['src/handlers.ts']).toContain('"btn:sys-verify-button"');
    expect(result.files['src/handlers.ts']).toContain('ctx.member.roles.add');
    expect(result.files['src/index.ts']).toContain('MessageFlags.Ephemeral');
  });
});
