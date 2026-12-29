import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compile } from '@dbs/compiler';
import { fromEditor } from '@dbs/project-schema';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { ticketSystem } from '../src/index';

const runner = `import assert from 'node:assert';
import { openTicket, closeTicket } from './tickets.mjs';
const made = [], sent = [];
const guild = { id: 'g', client: { user: { id: 'bot' } },
  roles: { everyone: { id: 'g' }, cache: [{ id: 'r', name: 'Support' }] },
  channels: { cache: made, create: async (o) => { made.push({ ...o, id: 'c' }); return { id: 'c', send: async () => {} }; } } };
const ctx = { member: { id: 'u', user: { username: 'ali' }, guild }, send: async (m) => sent.push(m.content) };
await openTicket(ctx, 'Support');
await openTicket(ctx, 'Support');
assert.equal(made.length, 1);
assert.deepStrictEqual(made[0].permissionOverwrites[0].deny, ['ViewChannel']);
let refused = false;
await closeTicket({ channel: { type: 0, topic: 'ticket:u:r' },
  member: { id: 'x', roles: { cache: new Set() }, permissions: { has: () => false } },
  reply: async () => { refused = true; } });
assert.ok(refused);
`;

const stub = `const ButtonStyle = { Danger: 4 }, ComponentType = { ActionRow: 1, Button: 2 };
const ChannelType = { GuildText: 0 }, MessageFlags = { Ephemeral: 64 };
const PermissionFlagsBits = { ViewChannel: 'ViewChannel', SendMessages: 'S', ReadMessageHistory: 'R', ManageChannels: 'M' };
`;

describe('ticket system', () => {
  it('keeps one private ticket per member', () => {
    const result = compile(fromEditor(ticketSystem()));
    if (!result.ok) throw new Error('compile failed');
    const source = result.files['src/tickets.ts']!;
    const dir = mkdtempSync(join(tmpdir(), 'dbs-'));
    try {
      const js = ts.transpileModule(source, { compilerOptions: { target: 9, module: 99 } });
      writeFileSync(
        join(dir, 'tickets.mjs'),
        stub + js.outputText.replace(/^import .*'discord.js';$/m, ''),
      );
      writeFileSync(join(dir, 'run.mjs'), runner);
      expect(() => execFileSync(process.execPath, [join(dir, 'run.mjs')])).not.toThrow();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
