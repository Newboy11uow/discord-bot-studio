export const context = `import type { BaseMessageOptions, GuildMember } from 'discord.js';

export interface Context {
  member: GuildMember;
  channelName?: string;
  target?: GuildMember;
  reason?: string;
  input?: string;
  amount?: number;
  response?: string;
  send: (message: BaseMessageOptions) => Promise<unknown>;
}
export type Handler = (ctx: Context) => Promise<void>;
`;

export const index = `import { Client, Events, GatewayIntentBits, ComponentType, MessageFlags, Partials, TextInputStyle } from 'discord.js';
import type { BaseMessageOptions, GuildMember } from 'discord.js';
import type { Handler } from './context.js';
import { tick } from './scheduler.js';
import { closeTicket } from './tickets.js';
import { finishGiveaways, joinGiveaway } from './giveaways.js';
import { buttons, commands, menus, modals, onJoin, onLeave, schedules, onMessage, onMessageDelete, onMessageEdit } from './handlers.js';

const token = process.env.DISCORD_TOKEN;
if (!token) throw new Error('DISCORD_TOKEN is missing in .env');

const client = new Client({
  intents: INTENTS.map((name) => GatewayIntentBits[name]),
  partials: [Partials.GuildMember],
});

client.once(Events.ClientReady, (c) => {
  console.log('Ready: ' + c.user.tag);
  // المسابقات محفوظة، فتنتهي حتى بعد إعادة التشغيل
  setInterval(() => {
    for (const guild of c.guilds.cache.values()) {
      void (async () => {
        const me = guild.members.me ?? (await guild.members.fetchMe());
        await tick(schedules, me, (handler) => run([handler], me));
      })().catch(console.error);
    }
  }, 30_000);
  setInterval(() => void finishGiveaways(c).catch(console.error), 15_000);
});
client.on(Events.Error, (error) => console.error(error));

async function run(
  handlers: Handler[],
  member: GuildMember,
  channelName?: string,
  send?: (message: BaseMessageOptions) => Promise<unknown>,
) {
  for (const handler of handlers) {
    try {
      await handler({
        member,
        ...(channelName ? { channelName } : {}),
        send: async (message) => {
          if (send) return send(message);
          if (!member.guild.systemChannel) throw new Error('No system channel in this server');
          return member.guild.systemChannel.send(message);
        },
      });
    } catch (error) {
      console.error(error);
    }
  }
}

client.on(Events.GuildMemberAdd, (member) => void run(onJoin, member));
// العضو المغادر قد يكون جزئياً: الرتب والصلاحيات لا تنطبق عليه
client.on(Events.GuildMemberRemove, (member) => void run(onLeave, member as GuildMember));

// تصل هذه الأحداث للرسائل الموجودة في ذاكرة البوت فقط، ورسائل البوتات تُتجاهل
client.on(Events.MessageCreate, (message) => {
  if (!message.inGuild() || !message.member || message.author.bot || message.webhookId) return;
  void run(onMessage, message.member, message.channel.name, (m) => message.channel.send(m));
});
client.on(Events.MessageDelete, (message) => {
  if (!message.inGuild() || !message.member || message.author.bot) return;
  const name = 'name' in message.channel ? message.channel.name : '';
  void run(onMessageDelete, message.member, name);
});
client.on(Events.MessageUpdate, (before, after) => {
  if (!after.inGuild() || !after.member || after.author.bot) return;
  if (before.editedTimestamp === after.editedTimestamp) return;
  const name = 'name' in after.channel ? after.channel.name : '';
  void run(onMessageEdit, after.member, name);
});

client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.inCachedGuild()) return;
  const isForm = interaction.isModalSubmit();
  if (!interaction.isChatInputCommand() && !interaction.isButton() && !interaction.isModalSubmit() && !interaction.isContextMenuCommand())
    return;
  // النموذج يجب أن يكون أول رد على الأمر
  const form = interaction.isChatInputCommand() ? modals[interaction.commandName] : undefined;
  if (interaction.isChatInputCommand() && form) {
    const input = {
      type: ComponentType.TextInput,
      custom_id: 'text',
      label: form.label,
      style: TextInputStyle.Paragraph,
      required: true,
      max_length: 1000,
    } as const;
    await interaction
      .showModal({
        custom_id: 'modal:' + interaction.commandName,
        title: form.title,
        components: [{ type: ComponentType.ActionRow, components: [input] }],
      })
      .catch(console.error);
    return;
  }
  if (interaction.isButton() && interaction.customId === 'ticket:close') {
    await closeTicket(interaction).catch(console.error);
    return;
  }
  if (interaction.isButton() && interaction.customId.startsWith('gw:')) {
    await joinGiveaway(interaction).catch(console.error);
    return;
  }
  const handler = interaction.isButton()
    ? buttons[interaction.customId]
    : interaction.isModalSubmit()
      ? commands[interaction.customId.slice('modal:'.length)]
      : interaction.isContextMenuCommand()
        ? menus[interaction.commandType + ':' + interaction.commandName]
        : commands[interaction.commandName];
  if (!handler) return;
  try {
    // ردود الأزرار تظهر لمن ضغط فقط
    const isMenu = interaction.isContextMenuCommand();
    const flags = interaction.isButton() || isForm || isMenu ? ({ flags: MessageFlags.Ephemeral } as const) : {};
    await interaction.deferReply(flags);
    let sent = false;
    const target = interaction.isChatInputCommand()
      ? interaction.options.getMember('user')
      : interaction.isUserContextMenuCommand()
        ? interaction.targetMember
        : interaction.isMessageContextMenuCommand()
          ? interaction.targetMessage.member
          : null;
    const reason = interaction.isChatInputCommand()
      ? interaction.options.getString('reason')
      : null;
    const textInput = interaction.isModalSubmit()
      ? interaction.fields.getTextInputValue('text')
      : interaction.isChatInputCommand()
        ? interaction.options.getString('text')
        : interaction.isMessageContextMenuCommand()
          ? interaction.targetMessage.content
          : null;
    const amount = interaction.isChatInputCommand()
      ? interaction.options.getInteger('amount')
      : null;
    await handler({
      member: interaction.member,
      ...(target ? { target } : {}),
      ...(reason ? { reason } : {}),
      ...(amount ? { amount } : {}),
      ...(textInput ? { input: textInput } : {}),
      send: async (message) => {
        sent = true;
        return interaction.followUp({ ...message, ...flags });
      },
    });
    if (!sent) await interaction.editReply('✓');
  } catch (error) {
    console.error(error);
    await interaction
      .followUp({ content: 'Error', flags: MessageFlags.Ephemeral })
      .catch(console.error);
  }
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => void client.destroy().then(() => process.exit(0)));
}

await client.login(token);
`;

export const deploy = `import { PermissionFlagsBits, REST, Routes } from 'discord.js';
import { commands, menus, payCommands, targetCommands, textCommands } from './handlers.js';

const { DISCORD_TOKEN, CLIENT_ID, GUILD_ID } = process.env;
if (!DISCORD_TOKEN || !CLIENT_ID || !GUILD_ID) throw new Error('Fill in .env first');

await new REST()
  .setToken(DISCORD_TOKEN)
  .put(Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID), {
    body: [
      ...Object.keys(menus).map((key) => ({
        type: Number(key.slice(0, 1)),
        name: key.slice(2),
      })),
      ...Object.keys(commands).map((name) => ({
      name,
      description: name,
      ...(targetCommands.includes(name)
        ? {
            default_member_permissions: PermissionFlagsBits.ModerateMembers.toString(),
            options: [
              { type: 6, name: 'user', description: 'Member', required: true },
              { type: 3, name: 'reason', description: 'Reason', max_length: 400 },
            ],
          }
        : {}),
      ...(payCommands.includes(name)
        ? {
            options: [
              { type: 6, name: 'user', description: 'Member', required: true },
              { type: 4, name: 'amount', description: 'Amount', required: true, min_value: 1, max_value: 1000000 },
            ],
          }
        : {}),
      ...(textCommands.includes(name)
        ? { options: [{ type: 3, name: 'text', description: 'Text', required: true, max_length: 300 }] }
        : {}),
    })),
    ],
  });
console.log('Commands registered');
`;

export const readme = `# Discord bot

يتطلب Node.js 22.13 أو أحدث.

1. npm install
2. انسخ .env.example إلى .env واملأ القيم. التوكن سر: لا تشاركه ولا ترفعه إلى Git.
3. فعّل Server Members Intent في Developer Portal إذا استخدمت حدث الانضمام.
4. ادعُ البوت بنطاقي bot وapplications.commands مع صلاحيات View Channels وSend Messages وEmbed Links، وManage Roles عند إعطاء رتب (ورتبة البوت أعلى منها).
5. npm run build
6. npm run deploy-commands
7. npm start

المتغيرات محفوظة في data.db، فلا تحذفه وخذ منه نسخة احتياطية.

رسائل حدث الانضمام تُرسل إلى System Channel. الانتظار لأكثر من 15 دقيقة بعد أمر أو زر يمنع الرد.
`;

export const database = `import type { GuildMember } from 'discord.js';
import { DatabaseSync } from 'node:sqlite';

type Scope = 'member' | 'guild' | 'global';
type Row = Record<string, unknown>;

const db = new DatabaseSync(process.env.DB_PATH ?? 'data.db');
db.exec(
  'CREATE TABLE IF NOT EXISTS vars (owner TEXT, name TEXT, value TEXT, PRIMARY KEY (owner, name))',
);

export const ID_COLUMN = 'INTEGER PRIMARY KEY AUTOINCREMENT';

export async function query(sql: string, params: (string | number)[] = []): Promise<Row[]> {
  return db.prepare(sql).all(...params);
}

function get(key: string, name: string): string {
  const row = db.prepare('SELECT value FROM vars WHERE owner = ? AND name = ?').get(key, name);
  return row ? String(row.value) : '';
}

function set(key: string, name: string, value: string): void {
  db.prepare('INSERT OR REPLACE INTO vars (owner, name, value) VALUES (?, ?, ?)').run(key, name, value);
}

// قراءة وتعديل في خطوة واحدة لا يقطعها تنفيذ آخر
export async function update(
  member: GuildMember,
  scope: Scope,
  name: string,
  change: (old: string) => string,
): Promise<string> {
  const key = owner(member, scope);
  const value = change(get(key, name));
  set(key, name, value);
  return value;
}

// الخصم والإضافة معاملة واحدة: إما أن يتما معاً أو لا يتم شيء
export async function transfer(member: GuildMember, to: GuildMember, amount: number): Promise<boolean> {
  const from = owner(member, 'member');
  const target = owner(to, 'member');
  db.exec('BEGIN IMMEDIATE');
  try {
    const balance = Number(get(from, 'coins'));
    if (!Number.isSafeInteger(amount) || amount <= 0 || balance < amount) {
      db.exec('ROLLBACK');
      return false;
    }
    set(from, 'coins', String(balance - amount));
    set(target, 'coins', String(Number(get(target, 'coins')) + amount));
    db.exec('COMMIT');
    return true;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

const owner = (member: GuildMember, scope: Scope) =>
  scope === 'global' ? '*' : scope === 'guild' ? member.guild.id : member.guild.id + ':' + member.id;

// الواجهة غير متزامنة حتى يمكن استبدال قاعدة البيانات دون تغيير المعالجات
export async function read(member: GuildMember, scope: Scope, name: string): Promise<string> {
  return get(owner(member, scope), name);
}

export async function write(member: GuildMember, scope: Scope, name: string, value: string): Promise<void> {
  await set(owner(member, scope), name, value);
}

export async function add(member: GuildMember, scope: Scope, name: string, amount: number): Promise<number> {
  return Number(await update(member, scope, name, (old) => String(Number(old) + amount)));
}

function parseList(value: string): string[] {
  try {
    const list: unknown = JSON.parse(value || '[]');
    return Array.isArray(list) ? list.map(String) : [];
  } catch {
    return [];
  }
}

export async function readList(member: GuildMember, scope: Scope, name: string): Promise<string[]> {
  return parseList(await read(member, scope, name));
}

// آخر 50 عنصراً فقط
export async function addItem(member: GuildMember, scope: Scope, name: string, item: string): Promise<void> {
  await update(member, scope, name, (old) => JSON.stringify([...parseList(old), item].slice(-50)));
}

export async function removeItem(member: GuildMember, scope: Scope, name: string, item: string): Promise<void> {
  await update(member, scope, name, (old) => JSON.stringify(parseList(old).filter((x) => x !== item)));
}`;

export const postgres = `import type { GuildMember } from 'discord.js';
import pg from 'pg';

type Scope = 'member' | 'guild' | 'global';
type Row = Record<string, unknown>;

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is missing in .env');
const pool = new pg.Pool({ connectionString: url });
pool.on('error', (error) => console.error(error));

export const ID_COLUMN = 'SERIAL PRIMARY KEY';

export async function query(sql: string, params: (string | number)[] = []): Promise<Row[]> {
  let index = 0;
  const result = await pool.query(sql.replace(/[?]/g, () => '$' + ++index), params);
  return result.rows as Row[];
}

await query(
  'CREATE TABLE IF NOT EXISTS vars (owner TEXT, name TEXT, value TEXT, PRIMARY KEY (owner, name))',
);

const SELECT = 'SELECT value FROM vars WHERE owner = $1 AND name = $2';
const ENSURE = "INSERT INTO vars (owner, name, value) VALUES ($1, $2, '') ON CONFLICT DO NOTHING";
const SAVE = 'UPDATE vars SET value = $3 WHERE owner = $1 AND name = $2';

async function get(key: string, name: string): Promise<string> {
  const rows = await query('SELECT value FROM vars WHERE owner = ? AND name = ?', [key, name]);
  return rows[0] ? String(rows[0].value) : '';
}

async function set(key: string, name: string, value: string): Promise<void> {
  await query(
    'INSERT INTO vars (owner, name, value) VALUES (?, ?, ?) ON CONFLICT (owner, name) DO UPDATE SET value = EXCLUDED.value',
    [key, name, value],
  );
}

async function transaction<T>(work: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

// قفل الصف يمنع تعديلين متزامنين
async function locked(client: pg.PoolClient, key: string, name: string): Promise<string> {
  await client.query(ENSURE, [key, name]);
  const result = await client.query<{ value: string }>(SELECT + ' FOR UPDATE', [key, name]);
  return result.rows[0]?.value ?? '';
}

export async function update(
  member: GuildMember,
  scope: Scope,
  name: string,
  change: (old: string) => string,
): Promise<string> {
  const key = owner(member, scope);
  return transaction(async (client) => {
    const value = change(await locked(client, key, name));
    await client.query(SAVE, [key, name, value]);
    return value;
  });
}

export async function transfer(member: GuildMember, to: GuildMember, amount: number): Promise<boolean> {
  const from = owner(member, 'member');
  const target = owner(to, 'member');
  if (!Number.isSafeInteger(amount) || amount <= 0 || from === target) return false;
  return transaction(async (client) => {
    // القفل بترتيب ثابت يمنع التعطل المتبادل
    const balances: Record<string, number> = {};
    for (const key of [from, target].sort()) balances[key] = Number(await locked(client, key, 'coins'));
    if (balances[from]! < amount) return false;
    await client.query(SAVE, [from, 'coins', String(balances[from]! - amount)]);
    await client.query(SAVE, [target, 'coins', String(balances[target]! + amount)]);
    return true;
  });
}

const owner = (member: GuildMember, scope: Scope) =>
  scope === 'global' ? '*' : scope === 'guild' ? member.guild.id : member.guild.id + ':' + member.id;

// الواجهة غير متزامنة حتى يمكن استبدال قاعدة البيانات دون تغيير المعالجات
export async function read(member: GuildMember, scope: Scope, name: string): Promise<string> {
  return get(owner(member, scope), name);
}

export async function write(member: GuildMember, scope: Scope, name: string, value: string): Promise<void> {
  await set(owner(member, scope), name, value);
}

export async function add(member: GuildMember, scope: Scope, name: string, amount: number): Promise<number> {
  return Number(await update(member, scope, name, (old) => String(Number(old) + amount)));
}

function parseList(value: string): string[] {
  try {
    const list: unknown = JSON.parse(value || '[]');
    return Array.isArray(list) ? list.map(String) : [];
  } catch {
    return [];
  }
}

export async function readList(member: GuildMember, scope: Scope, name: string): Promise<string[]> {
  return parseList(await read(member, scope, name));
}

// آخر 50 عنصراً فقط
export async function addItem(member: GuildMember, scope: Scope, name: string, item: string): Promise<void> {
  await update(member, scope, name, (old) => JSON.stringify([...parseList(old), item].slice(-50)));
}

export async function removeItem(member: GuildMember, scope: Scope, name: string, item: string): Promise<void> {
  await update(member, scope, name, (old) => JSON.stringify(parseList(old).filter((x) => x !== item)));
}`;

export const moderation = `import type { Context } from './context.js';

const needed = { kick: 'KickMembers', ban: 'BanMembers', timeout: 'ModerateMembers' } as const;

export async function moderate(
  ctx: Context,
  action: keyof typeof needed,
  minutes: number,
): Promise<boolean> {
  const deny = async (content: string) => {
    await ctx.send({ content });
    return false;
  };
  const { member, target } = ctx;
  if (!member.permissions.has(needed[action])) return deny('لا تملك الصلاحية لهذا الإجراء.');
  if (!target) return deny('العضو غير موجود في السيرفر.');
  if (target.id === member.id) return deny('لا يمكنك تنفيذ الإجراء على نفسك.');
  if (
    member.id !== member.guild.ownerId &&
    member.roles.highest.comparePositionTo(target.roles.highest) <= 0
  )
    return deny('رتبة العضو ليست أدنى من رتبتك.');
  const possible = { kick: target.kickable, ban: target.bannable, timeout: target.moderatable };
  if (!possible[action]) return deny('البوت لا يستطيع تنفيذ الإجراء على هذا العضو.');
  const reason = (ctx.reason ?? '-').slice(0, 400);
  if (action === 'kick') await target.kick(reason);
  else if (action === 'ban') await target.ban({ reason });
  else await target.timeout(minutes * 60_000, reason);
  return true;
}
`;

export const tickets = `import { ButtonStyle, ChannelType, ComponentType, MessageFlags, PermissionFlagsBits } from 'discord.js';
import type { ButtonInteraction } from 'discord.js';
import type { Context } from './context.js';

const opening = new Set<string>();
const chat = [
  PermissionFlagsBits.ViewChannel,
  PermissionFlagsBits.SendMessages,
  PermissionFlagsBits.ReadMessageHistory,
];

export async function openTicket(ctx: Context, roleName: string): Promise<void> {
  const { guild, id, user } = ctx.member;
  const key = guild.id + ':' + id;
  if (opening.has(key)) return;
  opening.add(key);
  try {
    const role = guild.roles.cache.find((r) => r.name === roleName);
    if (!role) throw new Error('Support role not found: ' + roleName);
    const open = guild.channels.cache.find(
      (c) => 'topic' in c && !!c.topic?.startsWith('ticket:' + id + ':'),
    );
    if (open) {
      await ctx.send({ content: 'لديك تذكرة مفتوحة: <#' + open.id + '>' });
      return;
    }
    const channel = await guild.channels.create({
      name: 'ticket-' + user.username,
      type: ChannelType.GuildText,
      topic: 'ticket:' + id + ':' + role.id,
      permissionOverwrites: [
        { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
        { id, allow: chat },
        { id: role.id, allow: chat },
        { id: guild.client.user.id, allow: chat },
      ],
    });
    await channel.send({
      content: 'اكتب مشكلتك هنا وسيرد عليك الفريق.',
      components: [{ type: ComponentType.ActionRow, components: [{ type: ComponentType.Button, style: ButtonStyle.Danger, label: 'إغلاق التذكرة', custom_id: 'ticket:close' }] }],
    });
    await ctx.send({ content: 'فُتحت تذكرتك: <#' + channel.id + '>' });
  } finally {
    opening.delete(key);
  }
}

// الإغلاق يمنع صاحب التذكرة ويُبقي السجل للفريق، دون حذف القناة
export async function closeTicket(interaction: ButtonInteraction<'cached'>): Promise<void> {
  const channel = interaction.channel;
  if (channel?.type !== ChannelType.GuildText) return;
  const [kind, owner, roleId] = (channel.topic ?? '').split(':');
  if (kind !== 'ticket' || !owner || !roleId) return;
  const { member } = interaction;
  const allowed =
    member.id === owner ||
    member.roles.cache.has(roleId) ||
    member.permissions.has(PermissionFlagsBits.ManageChannels);
  if (!allowed) {
    await interaction.reply({ content: 'لا يمكنك إغلاق هذه التذكرة.', flags: MessageFlags.Ephemeral });
    return;
  }
  await interaction.deferReply();
  await channel.permissionOverwrites.edit(owner, { ViewChannel: false });
  await channel.setTopic('closed:' + owner);
  await interaction.editReply('أُغلقت التذكرة.');
}
`;

export const economy = `import type { Context } from './context.js';
import { add, transfer, update } from './database.js';

const DAY = 24 * 60 * 60 * 1000;

export async function claimDaily(ctx: Context, amount: number): Promise<void> {
  let wait = 0;
  await update(ctx.member, 'member', 'daily_at', (old) => {
    wait = Number(old) + DAY - Date.now();
    return wait > 0 ? old : String(Date.now());
  });
  if (wait > 0) {
    await ctx.send({ content: 'عد بعد ' + Math.ceil(wait / 3_600_000) + ' ساعة.' });
    return;
  }
  const coins = await add(ctx.member, 'member', 'coins', amount);
  await ctx.send({ content: 'حصلت على ' + amount + '. رصيدك ' + coins });
}

export async function pay(ctx: Context): Promise<boolean> {
  const { member, target, amount } = ctx;
  let problem = '';
  if (!target || !amount) problem = 'حدد العضو والمبلغ.';
  else if (target.id === member.id || target.user.bot) problem = 'لا يمكن التحويل إلى هذا العضو.';
  else if (!(await transfer(member, target, amount))) problem = 'رصيدك لا يكفي.';
  if (problem) await ctx.send({ content: problem });
  return !problem;
}
`;

export const giveaways = `import { randomInt } from 'node:crypto';
import { ButtonStyle, ComponentType, MessageFlags } from 'discord.js';
import type { ButtonInteraction, Client } from 'discord.js';
import type { Context } from './context.js';
import { ID_COLUMN, query } from './database.js';

await query(
  'CREATE TABLE IF NOT EXISTS giveaways (id ' + ID_COLUMN + ', channel TEXT, prize TEXT, winners INTEGER, ends BIGINT, done INTEGER DEFAULT 0)',
);
await query('CREATE TABLE IF NOT EXISTS entries (giveaway INTEGER, "user" TEXT, PRIMARY KEY (giveaway, "user"))');

export async function startGiveaway(ctx: Context, prize: string, winners: number, minutes: number) {
  const ends = Date.now() + minutes * 60_000;
  const [row] = await query('INSERT INTO giveaways (prize, winners, ends) VALUES (?, ?, ?) RETURNING id', [prize, winners, ends]);
  const id = Number(row?.id);
  const button = { type: ComponentType.Button, style: ButtonStyle.Success, label: 'شارك', custom_id: 'gw:' + id } as const;
  const message = (await ctx.send({
    content: '🎉 ' + prize + ' — تنتهي <t:' + Math.floor(ends / 1000) + ':R>',
    components: [{ type: ComponentType.ActionRow, components: [button] }],
    allowedMentions: { parse: [] },
  })) as { channelId: string };
  await query('UPDATE giveaways SET channel = ? WHERE id = ?', [message.channelId, id]);
}

export async function joinGiveaway(interaction: ButtonInteraction): Promise<void> {
  const id = Number(interaction.customId.slice(3));
  const open = (await query('SELECT 1 FROM giveaways WHERE id = ? AND done = 0 AND ends > ?', [id, Date.now()])).length > 0;
  if (open) {
    await query('INSERT INTO entries (giveaway, "user") VALUES (?, ?) ON CONFLICT DO NOTHING', [id, interaction.user.id]);
  }
  await interaction.reply({
    content: open ? 'تم تسجيلك.' : 'انتهت المسابقة.',
    flags: MessageFlags.Ephemeral,
  });
}

export async function finishGiveaways(client: Client): Promise<void> {
  const due = await query('SELECT * FROM giveaways WHERE done = 0 AND ends <= ?', [Date.now()]);
  for (const row of due) {
    const id = Number(row.id);
    // تُعلَّم منتهية قبل الإعلان حتى لا يتكرر السحب
    const claimed = await query('UPDATE giveaways SET done = 1 WHERE id = ? AND done = 0 RETURNING id', [id]);
    if (!claimed.length) continue;
    const users = (await query('SELECT "user" FROM entries WHERE giveaway = ?', [id])).map((entry) => String(entry.user));
    const winners: string[] = [];
    while (users.length && winners.length < Number(row.winners)) {
      winners.push(...users.splice(randomInt(users.length), 1));
    }
    try {
      const channel = await client.channels.fetch(String(row.channel));
      if (!channel?.isSendable()) continue;
      const names = winners.map((w) => '<@' + w + '>').join(' ');
      await channel.send({
        content: winners.length ? '🎉 ' + names + ' ربح: ' + row.prize : 'لم يشارك أحد: ' + row.prize,
        allowedMentions: { users: winners },
      });
    } catch (error) {
      console.error(error);
    }
  }
}
`;

export const stats = `import { ChannelType, PermissionFlagsBits } from 'discord.js';
import type { Guild } from 'discord.js';

// يسمح Discord بتغيير اسم القناة مرتين كل 10 دقائق تقريباً
const INTERVAL = 6 * 60 * 1000;
const last = new Map<string, number>();
const pending = new Set<string>();

export async function updateStats(guild: Guild, prefix: string): Promise<void> {
  const key = guild.id + ':' + prefix;
  if (pending.has(key)) return;
  const wait = (last.get(key) ?? 0) + INTERVAL - Date.now();
  if (wait > 0) {
    // تحديث مؤجل واحد يلتقط كل التغييرات اللاحقة
    pending.add(key);
    setTimeout(() => {
      pending.delete(key);
      void updateStats(guild, prefix).catch(console.error);
    }, wait);
    return;
  }
  last.set(key, Date.now());
  const name = prefix + ': ' + guild.memberCount;
  const channel = guild.channels.cache.find(
    (c) => c.type === ChannelType.GuildVoice && c.name.startsWith(prefix + ': '),
  );
  if (channel) {
    await channel.setName(name);
  } else {
    await guild.channels.create({
      name,
      type: ChannelType.GuildVoice,
      permissionOverwrites: [{ id: guild.roles.everyone.id, deny: [PermissionFlagsBits.Connect] }],
    });
  }
}
`;

export const scheduler = `import type { GuildMember } from 'discord.js';
import type { Handler } from './context.js';
import { update } from './database.js';

interface Job {
  id: string;
  every: number;
  handler: Handler;
}

const running = new Set<string>();

// وقت آخر تشغيل محفوظ، فلا تعيد إعادة التشغيل ضبط المؤقت
export async function tick(jobs: Job[], me: GuildMember, run: (handler: Handler) => Promise<void>) {
  for (const job of jobs) {
    const name = '__job:' + job.id;
    const key = me.guild.id + name;
    if (running.has(key)) continue;
    let due = false;
    await update(me, 'guild', name, (old) => {
      // أول ظهور للمهمة يبدأ العد فقط
      due = !!old && Date.now() - Number(old) >= job.every;
      return due || !old ? String(Date.now()) : old;
    });
    if (!due) continue;
    running.add(key);
    void run(job.handler).finally(() => running.delete(key));
  }
}
`;

export const request = `import { lookup } from 'node:dns';
import { request as send } from 'node:https';
import { BlockList, isIP, type LookupFunction } from 'node:net';

const blocked = new BlockList();
for (const [network, bits] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3],
] as const) {
  blocked.addSubnet(network, bits, 'ipv4');
}

export function isPublic(address: string): boolean {
  if (isIP(address) === 4) return !blocked.check(address, 'ipv4');
  // IPv6 العام فقط، دون 6to4 و Teredo
  return /^[23][0-9a-f]{3}:/i.test(address) && !/^(2002:|2001:0{0,4}:)/i.test(address);
}

// الفحص عند الاتصال نفسه، فلا يفيد تغيير DNS بعد التحقق
const safeLookup: LookupFunction = (hostname, options, callback) => {
  lookup(hostname, { all: true }, (error, addresses) => {
    const first = addresses?.[0];
    if (error || !first || !addresses.every((a) => isPublic(a.address))) {
      callback(error ?? new Error('Blocked address'), '', 4);
    } else if (options.all) callback(null, addresses);
    else callback(null, first.address, first.family);
  });
};

export function request(
  method: string,
  url: string,
  content: string | undefined,
  secret: string | undefined,
): Promise<{ ok: boolean; text: string }> {
  return new Promise((resolve) => {
    const fail = (error: unknown) => {
      console.error(error);
      resolve({ ok: false, text: '' });
    };
    try {
      const target = new URL(url);
      const host = target.hostname.replace(/^\\[|\\]$/g, '');
      if (target.protocol !== 'https:' || (isIP(host) && !isPublic(host))) throw new Error('Blocked URL');
      const body = content === undefined ? undefined : JSON.stringify({ content, text: content });
      const req = send(
        target,
        {
          method,
          lookup: safeLookup,
          signal: AbortSignal.timeout(10_000),
          headers: {
            ...(body ? { 'content-type': 'application/json' } : {}),
            ...(secret ? { authorization: 'Bearer ' + secret } : {}),
          },
        },
        (res) => {
          // لا تتبع التحويلات، والرد محدود الحجم
          const chunks: Buffer[] = [];
          let size = 0;
          res.on('data', (chunk: Buffer) => {
            size += chunk.length;
            if (size > 65_536) req.destroy(new Error('Response too large'));
            else chunks.push(chunk);
          });
          res.on('error', fail);
          res.on('end', () => {
            const status = res.statusCode ?? 0;
            resolve({ ok: status >= 200 && status < 300, text: Buffer.concat(chunks).toString('utf8') });
          });
        },
      );
      req.on('error', fail);
      req.end(body);
    } catch (error) {
      fail(error);
    }
  });
}
`;
