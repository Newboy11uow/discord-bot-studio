import { compile } from '@dbs/compiler';
import { fromEditor } from '@dbs/project-schema';
import { describe, expect, it } from 'vitest';
import { pollSystem } from '../src/index';

describe('suggestions and polls', () => {
  it('registers text commands and keeps polls behind a permission', () => {
    const result = compile(fromEditor(pollSystem()));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const code = result.files['src/handlers.ts'];
    expect(code).toContain('textCommands: string[] = ["suggest","poll"]');
    expect(code).toContain('permissions.has("ManageGuild")');
  });
});
