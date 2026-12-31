import { describe, expect, it } from 'vitest';
import { startSession, type Driver } from './session';

const ids = { clientId: '1'.repeat(18), guildId: '2'.repeat(18) };

describe('test session', () => {
  it('redacts the token and stops when the time is up', async () => {
    let stops = 0;
    const lines: string[] = [];
    const driver: Driver = {
      async start(_files, _ids, token, onOutput) {
        onOutput(`login ${token} ok ${token}`);
        return { stop: async () => void stops++ };
      },
    };
    const session = await startSession(driver, {}, ids, 'secret', (l) => lines.push(l), 20);
    expect(await session.done).toBe('timeout');
    await session.stop();
    expect(stops).toBe(1);
    expect(lines).toEqual(['login [REDACTED] ok [REDACTED]']);
  });
});
