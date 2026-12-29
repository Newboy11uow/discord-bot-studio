import { emptyProject } from '@dbs/project-schema';
import { describe, expect, it } from 'vitest';
import { compile } from '../src/index';

describe('modal command', () => {
  it('opens a form and runs the flow on submit', () => {
    const result = compile({
      ...emptyProject(),
      nodes: [
        { id: 'm', type: 'event_modal_command', version: 1, fields: {} },
        { id: 'a', type: 'action_send_message', version: 1, fields: { TEXT: '{input}' } },
      ],
      connections: [{ from: 'm', to: 'a', slot: 'next' }],
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.files['src/handlers.ts']).toContain('"feedback":{"title":');
    expect(result.files['src/handlers.ts']).toContain('ctx.input');
    expect(result.files['src/index.ts']).toContain('showModal');
  });
});
