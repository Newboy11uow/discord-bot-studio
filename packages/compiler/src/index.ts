import { registry, type Message } from '@dbs/block-registry';
import { parseProject, type Project, type ProjectNode } from '@dbs/project-schema';
import * as templates from './templates';

// تمثيل وسيط بسيط: سطر، أو كتلة لها رأس وجسم وخاتمة
type Code = string | { open: string; body: Code[]; close: string };
const print = (code: Code[], depth = 0): string =>
  code
    .map((c) => {
      const pad = '  '.repeat(depth);
      if (typeof c === 'string') return `${pad}${c}\n`;
      return `${pad}${c.open}\n${print(c.body, depth + 1)}${pad}${c.close}\n`;
    })
    .join('');

// كل قيمة من المستخدم تمر من هنا فلا تصبح كوداً
const lit = (value: unknown) => JSON.stringify(value);

type Emit = (
  value: (name: string) => string | number,
  then: () => Code[],
  id: string,
  otherwise: () => Code[],
  tpl: (text: string | number, max?: number) => string,
) => Code[];

const branch = (test: string, then: Code[], otherwise: Code[]): Code[] => [
  { open: `if (${test}) {`, body: then, close: '} else {' },
  { open: '', body: otherwise, close: '}' },
];
const key = (v: (name: string) => string | number) =>
  `ctx.member, ${lit(v('SCOPE'))}, ${lit(v('NAME'))}`;

export const emitters: Record<string, Emit> = {
  action_send_channel: (v, _then, _id, _otherwise, tpl) => [
    {
      open: '{',
      body: [
        `const channel = ctx.member.guild.channels.cache.find((c) => c.name === ${lit(v('CHANNEL'))});`,
        `if (!channel?.isTextBased()) throw new Error(${lit(`Channel not found: ${v('CHANNEL')}`)});`,
        `await channel.send({ content: ${tpl(v('TEXT'))}, allowedMentions: { parse: [] } });`,
      ],
      close: '}',
    },
  ],
  action_moderate: (v) => [
    `if (!(await moderate(ctx, ${lit(v('ACTION'))}, ${Number(v('MINUTES'))}))) return;`,
  ],
  action_ticket_open: (v) => [`await openTicket(ctx, ${lit(v('ROLE'))});`],
  action_suggest: (v) => [
    {
      open: '{',
      body: [
        `const channel = ctx.member.guild.channels.cache.find((c) => c.name === ${lit(v('CHANNEL'))});`,
        `if (!channel?.isTextBased()) throw new Error(${lit(`Channel not found: ${v('CHANNEL')}`)});`,
        "if (!ctx.input) throw new Error('No suggestion text');",
        "const post = await channel.send({ embeds: [{ title: 'اقتراح', description: ctx.input.slice(0, 4000), footer: { text: ctx.member.user.username } }] });",
        "await post.react('👍');",
        "await post.react('👎');",
      ],
      close: '}',
    },
  ],
  action_poll: (v, _then, _id, _otherwise, tpl) => [
    `await ctx.send({ poll: { question: { text: ${tpl(v('QUESTION'), 300)} }, answers: ${lit(
      String(v('ANSWERS'))
        .split(/[,،]/)
        .map((a) => ({ text: a.trim() })),
    )}, duration: ${Number(v('HOURS'))}, allowMultiselect: false } });`,
  ],
  action_give_xp: (v, then) => {
    const read_ = (name: string) => `Number(read(ctx.member, "member", ${lit(name)}))`;
    const write_ = (name: string, value: string) =>
      `write(ctx.member, "member", ${lit(name)}, String(${value}));`;
    return [
      {
        open: `if (Date.now() - ${read_('xp_at')} >= ${Number(v('COOLDOWN')) * 1000}) {`,
        body: [
          write_('xp_at', 'Date.now()'),
          write_('xp', `${read_('xp')} + ${Number(v('AMOUNT'))}`),
          // المستوى n يحتاج 100 × n² نقطة
          {
            open: `if (Math.floor(Math.sqrt(${read_('xp')} / 100)) > ${read_('level')}) {`,
            body: [write_('level', `Math.floor(Math.sqrt(${read_('xp')} / 100))`), ...then()],
            close: '}',
          },
        ],
        close: '}',
      },
    ];
  },
  action_daily: (v) => [`await claimDaily(ctx, ${Number(v('AMOUNT'))});`],
  action_transfer: () => ['if (!(await pay(ctx))) return;'],
  action_giveaway: (v, _then, _id, _otherwise, tpl) => [
    `await startGiveaway(ctx, ${tpl(v('PRIZE'), 200)}, ${Number(v('WINNERS'))}, ${Number(v('MINUTES'))});`,
  ],
  function_call: (_v, _then, id) => [`await ${id}(ctx);`],
  list_add: (v) => [`writeList(${key(v)}, [...readList(${key(v)}), ${lit(v('VALUE'))}]);`],
  list_remove: (v) => [
    `writeList(${key(v)}, readList(${key(v)}).filter((x) => x !== ${lit(v('VALUE'))}));`,
  ],
  list_each: (v, then) => [
    { open: `for (const item of readList(${key(v)})) {`, body: then(), close: '}' },
  ],
  var_set: (v) => [`write(${key(v)}, ${lit(v('VALUE'))});`],
  var_add: (v) => [`write(${key(v)}, String(Number(read(${key(v)})) + ${Number(v('AMOUNT'))}));`],
  condition_var: (v, then, _id, otherwise) => {
    const op = v('OP');
    const test =
      op === 'eq'
        ? `read(${key(v)}) === ${lit(v('VALUE'))}`
        : `Number(read(${key(v)})) ${op === 'gt' ? '>' : '<'} Number(${lit(v('VALUE'))})`;
    return branch(test, then(), otherwise());
  },
  control_repeat: (v, then) => [
    // الكتلة تعزل اسم العدّاد في الحلقات المتداخلة
    { open: `for (let i = 0; i < ${Number(v('TIMES'))}; i++) {`, body: then(), close: '}' },
  ],
  control_try: (_v, then, _id, otherwise) => [
    { open: 'try {', body: then(), close: '} catch (error) {' },
    { open: '', body: ['console.error(error);', ...otherwise()], close: '}' },
  ],
  control_stop: () => ['return;'],
  action_send_message: (v, _then, _id, _otherwise, tpl) => [
    `await ctx.send({ content: ${tpl(v('TEXT'))}, allowedMentions: { parse: [] } });`,
  ],
  action_send_embed: (v, _then, _id, _otherwise, tpl) => [
    `await ctx.send({ embeds: [{ title: ${tpl(v('TITLE'), 256)}, description: ${tpl(v('TEXT'))} }] });`,
  ],
  condition_member: (v, then, _id, otherwise) =>
    branch(`${v('CHECK') === 'BOT' ? '' : '!'}ctx.member.user.bot`, then(), otherwise()),
  condition_permission: (v, then, _id, otherwise) =>
    branch(`ctx.member.permissions.has(${lit(v('PERMISSION'))})`, then(), otherwise()),
  action_give_role: (v) => [
    {
      open: '{',
      body: [
        `const role = ctx.member.guild.roles.cache.find((r) => r.name === ${lit(v('ROLE'))});`,
        `if (!role) throw new Error(${lit(`Role not found: ${v('ROLE')}`)});`,
        'await ctx.member.roles.add(role);',
      ],
      close: '}',
    },
  ],
  action_wait: (v) => [
    `await new Promise((resolve) => setTimeout(resolve, ${Number(v('SECONDS')) * 1000}));`,
  ],
  action_button: (v, _then, id) => [
    `await ctx.send({ components: [{ type: ComponentType.ActionRow, components: [{ type: ComponentType.Button, style: ButtonStyle.Primary, label: ${lit(v('LABEL'))}, custom_id: ${lit(id)} }] }] });`,
  ],
};

export interface CompileError {
  nodeId?: string;
  message: Message;
}
export type CompileResult =
  { ok: true; files: Record<string, string> } | { ok: false; errors: CompileError[] };

export function compile(input: Project): CompileResult {
  const fail = (ar: string, en: string, nodeId?: string): CompileResult => ({
    ok: false,
    errors: [{ message: { ar, en }, ...(nodeId ? { nodeId } : {}) }],
  });
  const parsed = parseProject(JSON.stringify(input));
  if (!parsed.ok) return { ok: false, errors: parsed.errors };
  const { nodes, connections } = parsed.project;

  const byId = new Map(nodes.map((n) => [n.id, n]));
  const next = (id: string, slot: string) =>
    byId.get(connections.find((c) => c.from === id && c.slot === slot)?.to ?? '');
  const value = (node: ProjectNode) => (name: string) =>
    node.fields[name] ?? registry.get(node.type)!.fields[name]!.default;

  const visited = new Set<string>();
  const buttons: Code[] = [];
  let tooManyLoops = false;
  let peak = 1;
  let problem: CompileResult | undefined;
  const defs = new Map<string, ProjectNode>();
  for (const node of nodes.filter((n) => n.type === 'function_def')) {
    const name = String(value(node)('NAME'));
    if (defs.has(name)) return fail('اسم دالة مكرر', 'Duplicate function name', node.id);
    defs.set(name, node);
  }
  const functions = new Map<string, { id: string; peak: number; code?: Code }>();
  const useFunction = (name: string) => {
    const known = functions.get(name);
    if (known) {
      if (!known.code) problem = fail('دالة تستدعي نفسها', 'Recursive function');
      return known;
    }
    const def = defs.get(name);
    const entry: { id: string; peak: number; code?: Code } = { id: `fn${functions.size}`, peak: 1 };
    if (!def) {
      problem = fail('دالة غير معرّفة', 'Unknown function');
      return entry;
    }
    functions.set(name, entry);
    visited.add(def.id);
    const outer = peak;
    peak = 1;
    const body = chain(next(def.id, 'next'));
    entry.peak = peak;
    peak = outer;
    entry.code = {
      open: `async function ${entry.id}(ctx: Context): Promise<void> {`,
      body,
      close: '}',
    };
    return entry;
  };
  const template =
    (inList: boolean) =>
    (input: string | number, max = 2000) => {
      const parts = String(input).split(
        /(\{(?:item|user|server|channel|target|reason|input|amount|(?:member|guild|global)\.[^{}]{1,50})\})/,
      );
      if (parts.length === 1) return lit(input);
      const code = parts.map((part, i) => {
        if (i % 2 === 0) return lit(part);
        if (part === '{item}') {
          if (!inList)
            problem = fail('{item} يعمل داخل «لكل عنصر» فقط', '{item} needs a list loop');
          return 'item';
        }
        if (part === '{user}') return 'ctx.member.user.username';
        if (part === '{channel}') return "(ctx.channelName ?? '?')";
        if (part === '{target}') return "(ctx.target?.user.username ?? '?')";
        if (part === '{reason}') return "(ctx.reason ?? '-')";
        if (part === '{amount}') return "String(ctx.amount ?? '?')";
        if (part === '{input}') return "(ctx.input ?? '?')";
        if (part === '{server}') return 'ctx.member.guild.name';
        const [scope, ...name] = part.slice(1, -1).split('.');
        const variable = name.join('.');
        const read = `read(ctx.member, ${lit(scope)}, ${lit(variable)})`;
        return ['xp', 'level', 'coins'].includes(variable) ? `(${read} || '0')` : read;
      });
      return `(${code.join(' + ')}).slice(0, ${max})`;
    };
  const chain = (start: ProjectNode | undefined, runs = 1, inList = false): Code[] => {
    const code: Code[] = [];
    for (let node = start; node; node = next(node.id, 'next')) {
      visited.add(node.id);
      const current: ProjectNode = node;
      const isList = current.type === 'list_each';
      const times = isList
        ? 50
        : current.type === 'control_repeat'
          ? Number(value(current)('TIMES'))
          : 1;
      const called =
        current.type === 'function_call' ? useFunction(String(value(current)('NAME'))) : undefined;
      const cost = runs * times * (called?.peak ?? 1);
      peak = Math.max(peak, cost);
      if (cost > 500) tooManyLoops = true;
      const then = () => chain(next(current.id, 'then'), runs * times, inList || isList);
      const otherwise = () => chain(next(current.id, 'else'), runs, inList);
      // معرّف ثابت من القطعة نفسها، فلا يتغير بإعادة التصدير
      const buttonId = current.type === 'action_button' ? `btn:${current.id}`.slice(0, 100) : '';
      if (buttonId)
        buttons.push({ open: `${lit(buttonId)}: async (ctx) => {`, body: then(), close: '},' });
      code.push(
        ...emitters[current.type]!(
          value(current),
          then,
          called?.id ?? buttonId,
          otherwise,
          template(inList),
        ),
      );
    }
    return code;
  };

  const joins: Code[] = [];
  const leaves: Code[] = [];
  const deletes: Code[] = [];
  const edits: Code[] = [];
  const messageCreates: Code[] = [];
  const messageLists: Record<string, Code[]> = {
    event_message_create: messageCreates,
    event_message_delete: deletes,
    event_message_edit: edits,
  };
  const commands = new Map<string, Code>();
  const targetCommands: string[] = [];
  const textCommands: string[] = [];
  const payCommands: string[] = [];
  for (const node of nodes) {
    if (registry.get(node.type)!.category !== 'event') continue;
    if (node.type === 'function_def') continue;
    visited.add(node.id);
    const body = chain(next(node.id, 'next'));
    const messageList = messageLists[node.type];
    if (messageList) {
      messageList.push({ open: 'async (ctx) => {', body, close: '},' });
    } else if (node.type === 'event_member_leave') {
      leaves.push({ open: 'async (ctx) => {', body, close: '},' });
    } else if (node.type === 'event_member_join') {
      joins.push({ open: 'async (ctx) => {', body, close: '},' });
    } else {
      const name = String(value(node)('NAME'));
      if (!/^[a-z0-9_-]{1,32}$/.test(name) || commands.has(name))
        return fail(
          'اسم الأمر مكرر أو غير صالح (حروف إنجليزية صغيرة وأرقام)',
          'Invalid or duplicate command name',
          node.id,
        );
      if (node.type === 'event_target_command') targetCommands.push(name);
      if (node.type === 'event_text_command') textCommands.push(name);
      if (node.type === 'event_pay_command') payCommands.push(name);
      commands.set(name, { open: `${lit(name)}: async (ctx) => {`, body, close: '},' });
    }
  }
  for (const name of defs.keys()) useFunction(name);
  if (problem) return problem;
  if (tooManyLoops) return fail('التكرارات المتداخلة تتجاوز 500', 'Nested loops exceed 500 runs');
  if (
    !joins.length &&
    !leaves.length &&
    !deletes.length &&
    !edits.length &&
    !messageCreates.length &&
    !commands.size
  )
    return fail('أضف قطعة حدث أولاً', 'Add an event block');
  if (visited.size !== nodes.length)
    return fail('توجد قطع غير متصلة بحدث', 'Some blocks are not connected to an event');

  const handlers = print([
    "import { ButtonStyle, ComponentType } from 'discord.js';",
    "import type { Handler } from './context.js';",
    "import { read, readList, write, writeList } from './database.js';",
    "import type { Context } from './context.js';",
    "import { moderate } from './moderation.js';",
    "import { openTicket } from './tickets.js';",
    "import { claimDaily, pay } from './economy.js';",
    "import { startGiveaway } from './giveaways.js';",
    ...[...functions.values()].map((f) => f.code!),
    { open: 'export const onJoin: Handler[] = [', body: joins, close: '];' },
    { open: 'export const onLeave: Handler[] = [', body: leaves, close: '];' },
    { open: 'export const onMessageDelete: Handler[] = [', body: deletes, close: '];' },
    { open: 'export const onMessage: Handler[] = [', body: messageCreates, close: '];' },
    { open: 'export const onMessageEdit: Handler[] = [', body: edits, close: '];' },
    {
      open: 'export const commands: Record<string, Handler> = {',
      body: [...commands.values()],
      close: '};',
    },
    `export const targetCommands: string[] = ${lit(targetCommands)};`,
    `export const textCommands: string[] = ${lit(textCommands)};`,
    `export const payCommands: string[] = ${lit(payCommands)};`,
    { open: 'export const buttons: Record<string, Handler> = {', body: buttons, close: '};' },
  ]);
  const intents = [
    'Guilds',
    ...(joins.length || leaves.length ? ['GuildMembers'] : []),
    ...(deletes.length || edits.length || messageCreates.length ? ['GuildMessages'] : []),
  ];
  const json = (data: unknown) => `${JSON.stringify(data, null, 2)}\n`;

  return {
    ok: true,
    files: {
      'src/index.ts': templates.index.replace('INTENTS.map', `(${lit(intents)} as const).map`),
      'src/context.ts': templates.context,
      'src/database.ts': templates.database,
      'src/moderation.ts': templates.moderation,
      'src/tickets.ts': templates.tickets,
      'src/economy.ts': templates.economy,
      'src/giveaways.ts': templates.giveaways,
      'src/handlers.ts': handlers,
      'src/deploy-commands.ts': templates.deploy,
      'package.json': json({
        name: 'my-discord-bot',
        private: true,
        type: 'module',
        engines: { node: '>=22.13' },
        scripts: {
          build: 'tsc',
          start: 'node --env-file=.env dist/index.js',
          'deploy-commands': 'node --env-file=.env dist/deploy-commands.js',
        },
        dependencies: { 'discord.js': '^14.25.1' },
        devDependencies: { typescript: '~5.9.0', '@types/node': '^22.0.0' },
      }),
      'tsconfig.json': json({
        compilerOptions: {
          target: 'ES2022',
          module: 'NodeNext',
          strict: true,
          skipLibCheck: true,
          rootDir: 'src',
          outDir: 'dist',
          types: ['node'],
        },
        include: ['src'],
      }),
      '.env.example': 'DISCORD_TOKEN=\nCLIENT_ID=\nGUILD_ID=\n',
      '.gitignore': 'node_modules/\ndist/\n.env\ndata.db*\n',
      'README.md': templates.readme,
    },
  };
}
