import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { compile } from '@dbs/compiler';
import '@dbs/plugins';
import { parseProject } from '@dbs/project-schema';
import { docker } from './docker';
import { startSession } from './session';

let hidden = false;
const output = new Writable({
  write(chunk, _encoding, callback) {
    if (!hidden) process.stdout.write(chunk);
    callback();
  },
});

const file = process.argv[2];
if (!file) throw new Error('Usage: pnpm --filter @dbs/test-runner start <project.json>');
// يُبنى الكود هنا من المشروع، ولا تُقبل ملفات جاهزة للتشغيل
const parsed = parseProject(await readFile(resolve(process.env.INIT_CWD ?? '.', file), 'utf8'));
if (!parsed.ok) throw new Error(parsed.errors.map((e) => e.message.en).join(', '));
const compiled = compile(parsed.project);
if (!compiled.ok) throw new Error(compiled.errors.map((e) => e.message.en).join(', '));

const prompt = createInterface({ input: process.stdin, output, terminal: true });
const clientId = (await prompt.question('Client ID: ')).trim();
const guildId = (await prompt.question('Test server (Guild) ID: ')).trim();
process.stdout.write('Bot token (hidden): ');
hidden = true;
const token = (await prompt.question('')).trim();
prompt.close();
process.stdout.write('\n');

const session = await startSession(
  docker,
  compiled.files,
  { clientId, guildId },
  token,
  console.log,
);
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => void session.stop());
console.log(`Session ended: ${await session.done}`);
