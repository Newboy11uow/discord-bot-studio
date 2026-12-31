import { emptyProject } from '@dbs/project-schema';
import { describe, expect, it } from 'vitest';
import { compile } from '../src/index';

describe('readiness feedback', () => {
  it('points at the block that is not connected', () => {
    const result = compile({
      ...emptyProject(),
      nodes: [
        { id: 'e', type: 'event_command', version: 1, fields: {} },
        { id: 'loose', type: 'action_wait', version: 1, fields: {} },
      ],
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors[0]).toHaveProperty('nodeId', 'loose');
  });
});
