import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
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
  const codes = (value: unknown) => {
    const result = parseProject(JSON.stringify(value));
    return result.ok ? [] : result.errors.map((e) => e.code);
  };

  it('keeps every connection through save and load', () => {
    const saved = fromEditor(state);
    const result = parseProject(JSON.stringify(saved));
    expect(result.ok).toBe(true);
    if (result.ok) expect(fromEditor(toEditor(result.project), result.project)).toEqual(saved);
  });

  it('reports each kind of error', () => {
    const base = fromEditor(state);
    expect(codes({ formatVersion: 9 })).toEqual(['version']);
    expect(codes({ ...base, metadata: {} })).toContain('shape');
    expect(
      codes({ ...base, connections: [...base.connections, { from: 'd', to: 'b', slot: 'next' }] }),
    ).toContain('connection');
    const node = { id: 'z', type: 'action_wait', version: 1, fields: { SECONDS: -1 } };
    expect(codes({ ...base, nodes: [...base.nodes, node] })).toEqual(['field']);
    const integration = { id: 'i', type: 'http', name: 'x', config: { apiKey: 'x' } };
    expect(codes({ ...base, integrations: [integration] })).toEqual(['secret']);
  });

  it('migrates version 1 and accepts the example', () => {
    const old = {
      formatVersion: 1,
      nodes: [{ id: 'a', type: 'event_member_join', fields: {} }],
      connections: [],
    };
    expect(codes(old)).toEqual([]);
    const example = readFileSync(
      new URL('../../../examples/welcome.json', import.meta.url),
      'utf8',
    );
    expect(parseProject(example).ok).toBe(true);
  });
});
