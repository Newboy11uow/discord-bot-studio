import { describe, expect, it } from 'vitest';
import { fromEditor, parseProject, toEditor, type EditorState } from '../src/index';

const state: EditorState = {
  blocks: {
    languageVersion: 0,
    blocks: [
      {
        id: 'a',
        type: 'event_member_join',
        x: 10,
        y: 20,
        next: {
          block: {
            id: 'b',
            type: 'condition_member',
            fields: { CHECK: 'NOT_BOT' },
            inputs: {
              THEN: { block: { id: 'c', type: 'action_give_role', fields: { ROLE: 'Member' } } },
            },
            next: { block: { id: 'd', type: 'action_wait', fields: { SECONDS: 3 } } },
          },
        },
      },
    ],
  },
};

describe('project format', () => {
  it('keeps every connection through save and load', () => {
    const saved = fromEditor(state);
    const loaded = parseProject(JSON.stringify(saved));
    expect(fromEditor(toEditor(loaded))).toEqual(saved);
    expect(saved.connections).toHaveLength(3);
  });

  it('rejects cycles and unknown versions', () => {
    const saved = fromEditor(state);
    saved.connections.push({ from: 'd', to: 'b', slot: 'next' });
    expect(() => parseProject(JSON.stringify(saved))).toThrow();
    expect(() => parseProject('{"formatVersion":9}')).toThrow();
  });
});
