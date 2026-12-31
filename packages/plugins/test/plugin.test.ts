import { compile } from '@dbs/compiler';
import { emptyProject } from '@dbs/project-schema';
import { describe, expect, it } from 'vitest';
import { installPlugin } from '../src/index';
import { dice } from '../src/dice';

const project = (sides: number) => ({
  ...emptyProject(),
  nodes: [
    { id: 'e', type: 'event_command', version: 1, fields: {} },
    { id: 'd', type: 'dice_roll', version: 1, fields: { SIDES: sides } },
  ],
  connections: [{ from: 'e', to: 'd', slot: 'next' as const }],
});

describe('plugin api', () => {
  it('validates and compiles a plugin block', () => {
    const result = compile(project(20));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.files['src/handlers.ts']).toContain('Math.random() * 20');
    expect(compile(project(1)).ok).toBe(false);
    expect(() => installPlugin(dice)).toThrow();
  });
});
