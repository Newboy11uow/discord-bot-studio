import { execFile, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import { promisify } from 'node:util';
import type { Driver } from './session';

const run = promisify(execFile);

const DOCKERFILE = `FROM node:22-alpine
WORKDIR /app
COPY package.json ./
RUN npm install --ignore-scripts --no-audit --no-fund
COPY . .
RUN npm run build
USER node
`;

// التوكن يصل عبر stdin، فلا يظهر في أوامر Docker ولا في إعدادات الحاوية
const ENTRY =
  'IFS= read -r DISCORD_TOKEN; export DISCORD_TOKEN; node dist/deploy-commands.js && exec node dist/index.js';

export const docker: Driver = {
  async start(files, ids, token, onOutput, onExit) {
    const name = `dbs-test-${randomUUID()}`;
    const dir = await mkdtemp(join(tmpdir(), 'dbs-run-'));
    try {
      for (const [path, content] of Object.entries(files)) {
        await mkdir(dirname(join(dir, path)), { recursive: true });
        await writeFile(join(dir, path), content);
      }
      await writeFile(join(dir, 'Dockerfile'), DOCKERFILE);
      onOutput('Building the test image...');
      await run('docker', ['build', '-t', name, dir], { maxBuffer: 10_000_000 });
    } finally {
      await rm(dir, { recursive: true, force: true });
    }

    const child = spawn('docker', [
      'run',
      '--rm',
      '-i',
      '--init',
      '--name',
      name,
      '--read-only',
      '--tmpfs',
      '/data:uid=1000,gid=1000,size=32m',
      '--memory',
      '256m',
      '--cpus',
      '0.5',
      '--pids-limit',
      '100',
      '--cap-drop',
      'ALL',
      '--security-opt',
      'no-new-privileges',
      '--log-driver',
      'none',
      '-e',
      `CLIENT_ID=${ids.clientId}`,
      '-e',
      `GUILD_ID=${ids.guildId}`,
      '-e',
      'DB_PATH=/data/data.db',
      name,
      'sh',
      '-c',
      ENTRY,
    ]);
    for (const stream of [child.stdout, child.stderr]) {
      createInterface({ input: stream }).on('line', onOutput);
    }
    child.stdin.on('error', () => {});
    child.stdin.end(`${token}\n`);

    const cleanup = async () => {
      await run('docker', ['rm', '-f', name]).catch(() => {});
      await run('docker', ['rmi', '-f', name]).catch(() => {});
    };
    const exit = () => void cleanup().finally(onExit);
    child.on('error', exit);
    child.on('close', exit);
    return { stop: cleanup };
  },
};
