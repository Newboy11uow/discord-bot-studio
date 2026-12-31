export interface Running {
  stop: () => Promise<void>;
}
export interface Driver {
  start(
    files: Record<string, string>,
    ids: { clientId: string; guildId: string },
    token: string,
    onOutput: (line: string) => void,
    onExit: () => void,
  ): Promise<Running>;
}

// جلسة مؤقتة: التوكن لا يُخزن هنا، ويُحجب من كل سطر خارج
export async function startSession(
  driver: Driver,
  files: Record<string, string>,
  ids: { clientId: string; guildId: string },
  token: string,
  log: (line: string) => void,
  ttlMs = 15 * 60_000,
) {
  if (!token) throw new Error('Token is required');
  if (![ids.clientId, ids.guildId].every((id) => /^\d{17,20}$/.test(id)))
    throw new Error('Client ID and Guild ID must be Discord IDs');

  let finish: (reason: string) => void = () => {};
  const done = new Promise<string>((resolve) => (finish = resolve));
  const running = await driver.start(
    files,
    ids,
    token,
    (line) => log(line.split(token).join('[REDACTED]')),
    () => finish('exited'),
  );

  let stopping: Promise<void> | undefined;
  const stop = (reason = 'stopped') => {
    stopping ??= running.stop().finally(() => finish(reason));
    return stopping;
  };
  const timer = setTimeout(() => void stop('timeout').catch(console.error), ttlMs);
  return { stop, done: done.finally(() => clearTimeout(timer)) };
}
