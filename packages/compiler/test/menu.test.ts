import { emptyProject } from '@dbs/project-schema';
import { describe, expect, it } from 'vitest';
import { compile } from '../src/index';

describe('context menus', () => {
  it('registers a message command and exposes its text', () => {
    const result = compile({
      ...emptyProject(),
      nodes: [
        { id: 'm', type: 'event_message_menu', version: 1, fields: { NAME: 'Report' } },
        { id: 'a', type: 'action_send_message', version: 1, fields: { TEXT: '{input}' } },
      ],
      connections: [{ from: 'm', to: 'a', slot: 'next' }],
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.files['src/handlers.ts']).toContain('"3:Report"');
    expect(result.files['src/index.ts']).toContain('targetMessage.content');
    expect(result.files['src/deploy-commands.ts']).toContain('Object.keys(menus)');
  });
});
