export const context = `import type { BaseMessageOptions, GuildMember } from 'discord.js';

export interface Context {
  member: GuildMember;
  channelName?: string;
  target?: GuildMember;
  reason?: string;
  input?: string;
  amount?: number;
  send: (message: BaseMessageOptions) => Promise<unknown>;
}
export type Handler = (ctx: Context) => Promise<void>;
`;

export const index = `import { Client, Events, GatewayIntentBits, MessageFlags, Partials } from 'discord.js';
import type { BaseMessageOptions, GuildMember } from 'discord.js';
import type { Handler } from './context.js';
import { closeTicket } from './tickets.js';
import { finishGiveaways, joinGiveaway } from './giveaways.js';
import { buttons, commands, onJoin, onLeave, onMessage, onMessageDelete, onMessageEdit } from './handlers.js';

const token = process.env.DISCORD_TOKEN;
if (!token) throw new Error('DISCORD_TOKEN is missing in .env');

const client = new Client({
  intents: INTENTS.map((name) => GatewayIntentBits[name]),
  partials: [Partials.GuildMember],
});

client.once(Events.ClientReady, (c) => {
  console.log('Ready: ' + c.user.tag);
  // المسابقات محفوظة، فتنتهي حتى بعد إعادة التشغيل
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
      const input = interaction.isChatInputCommand() ? interaction.options.getString('text') : null;
    const amount = interaction.isChatInputCommand()
      ? interaction.options.getInteger('amount')
      : null;
    await handler({
      ...(amount ? { amount } : {}),
      ...(input ? { input } : {}),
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
  if (!interaction.isChatInputCommand() && !interaction.isButton()) return;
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
    : commands[interaction.commandName];
  if (!handler) return;
  try {
    // ردود الأزرار تظهر لمن ضغط فقط
    const flags = interaction.isButton() ? ({ flags: MessageFlags.Ephemeral } as const) : {};
    await interaction.deferReply(flags);
    let sent = false;
    const target = interaction.isChatInputCommand()
      ? interaction.options.getMember('user')
      : null;
    const reason = interaction.isChatInputCommand()
      ? interaction.options.getString('reason')
      : null;
    await handler({
      member: interaction.member,
      ...(target ? { target } : {}),
      ...(reason ? { reason } : {}),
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
import { commands, payCommands, targetCommands, textCommands } from './handlers.js';

const { DISCORD_TOKEN, CLIENT_ID, GUILD_ID } = process.env;
if (!DISCORD_TOKEN || !CLIENT_ID || !GUILD_ID) throw new Error('Fill in .env first');

await new REST()
  .setToken(DISCORD_TOKEN)
  .put(Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID), {
    body: Object.keys(commands).map((name) => ({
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

export const db = new DatabaseSync(process.env.DB_PATH ?? 'data.db');
db.exec(
  'CREATE TABLE IF NOT EXISTS vars (owner TEXT, name TEXT, value TEXT, PRIMARY KEY (owner, name))',
);

const owner = (member: GuildMember, scope: Scope) =>
  scope === 'global' ? '*' : scope === 'guild' ? member.guild.id : member.guild.id + ':' + member.id;

export function read(member: GuildMember, scope: Scope, name: string): string {
  const row = db
    .prepare('SELECT value FROM vars WHERE owner = ? AND name = ?')
    .get(owner(member, scope), name);
  return row ? String(row.value) : '';
}

export function write(member: GuildMember, scope: Scope, name: string, value: string): void {
  db.prepare('INSERT OR REPLACE INTO vars (owner, name, value) VALUES (?, ?, ?)').run(
    owner(member, scope),
    name,
    value,
  );
}

// الخصم والإضافة معاملة واحدة: إما أن يتما معاً أو لا يتم شيء
export function transfer(member: GuildMember, to: GuildMember, amount: number): boolean {
  db.exec('BEGIN IMMEDIATE');
  try {
    const balance = Number(read(member, 'member', 'coins'));
    if (!Number.isSafeInteger(amount) || amount <= 0 || balance < amount) {
      db.exec('ROLLBACK');
      return false;
    }
    write(member, 'member', 'coins', String(balance - amount));
    write(to, 'member', 'coins', String(Number(read(to, 'member', 'coins')) + amount));
    db.exec('COMMIT');
    return true;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export function readList(member: GuildMember, scope: Scope, name: string): string[] {
  try {
    const list: unknown = JSON.parse(read(member, scope, name) || '[]');
    return Array.isArray(list) ? list.map(String) : [];
  } catch {
    return [];
  }
}

export function writeList(member: GuildMember, scope: Scope, name: string, list: string[]): void {
  // آخر 50 عنصراً فقط
  write(member, scope, name, JSON.stringify(list.slice(-50)));
}
`;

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
import { read, transfer, write } from './database.js';

const DAY = 24 * 60 * 60 * 1000;

export async function claimDaily(ctx: Context, amount: number): Promise<void> {
  const last = Number(read(ctx.member, 'member', 'daily_at'));
  const wait = last + DAY - Date.now();
  if (wait > 0) {
    await ctx.send({ content: 'عد بعد ' + Math.ceil(wait / 3_600_000) + ' ساعة.' });
    return;
  }
  write(ctx.member, 'member', 'daily_at', String(Date.now()));
  const coins = Number(read(ctx.member, 'member', 'coins')) + amount;
  write(ctx.member, 'member', 'coins', String(coins));
  await ctx.send({ content: 'حصلت على ' + amount + '. رصيدك ' + coins });
}

export async function pay(ctx: Context): Promise<boolean> {
  const { member, target, amount } = ctx;
  let problem = '';
  if (!target || !amount) problem = 'حدد العضو والمبلغ.';
  else if (target.id === member.id || target.user.bot) problem = 'لا يمكن التحويل إلى هذا العضو.';
  else if (!transfer(member, target, amount)) problem = 'رصيدك لا يكفي.';
  if (problem) await ctx.send({ content: problem });
  return !problem;
}
`;

export const giveaways = `import { randomInt } from 'node:crypto';
import { ButtonStyle, ComponentType, MessageFlags } from 'discord.js';
import type { ButtonInteraction, Client } from 'discord.js';
import type { Context } from './context.js';
import { db } from './database.js';

db.exec(
  'CREATE TABLE IF NOT EXISTS giveaways (id INTEGER PRIMARY KEY AUTOINCREMENT, channel TEXT, prize TEXT, winners INTEGER, ends INTEGER, done INTEGER DEFAULT 0); ' +
    'CREATE TABLE IF NOT EXISTS entries (giveaway INTEGER, user TEXT, PRIMARY KEY (giveaway, user))',
);

export async function startGiveaway(ctx: Context, prize: string, winners: number, minutes: number) {
  const ends = Date.now() + minutes * 60_000;
  const id = Number(
    db
      .prepare('INSERT INTO giveaways (prize, winners, ends) VALUES (?, ?, ?)')
      .run(prize, winners, ends).lastInsertRowid,
  );
  const button = { type: ComponentType.Button, style: ButtonStyle.Success, label: 'شارك', custom_id: 'gw:' + id } as const;
  const message = (await ctx.send({
    content: '🎉 ' + prize + ' — تنتهي <t:' + Math.floor(ends / 1000) + ':R>',
    components: [{ type: ComponentType.ActionRow, components: [button] }],
    allowedMentions: { parse: [] },
  })) as { channelId: string };
  db.prepare('UPDATE giveaways SET channel = ? WHERE id = ?').run(message.channelId, id);
}

export async function joinGiveaway(interaction: ButtonInteraction): Promise<void> {
  const id = Number(interaction.customId.slice(3));
  const open = db
    .prepare('SELECT 1 FROM giveaways WHERE id = ? AND done = 0 AND ends > ?')
    .get(id, Date.now());
  if (open) {
    db.prepare('INSERT OR IGNORE INTO entries VALUES (?, ?)').run(id, interaction.user.id);
  }
  await interaction.reply({
    content: open ? 'تم تسجيلك.' : 'انتهت المسابقة.',
    flags: MessageFlags.Ephemeral,
  });
}

export async function finishGiveaways(client: Client): Promise<void> {
  const due = db.prepare('SELECT * FROM giveaways WHERE done = 0 AND ends <= ?').all(Date.now());
  for (const row of due) {
    const id = Number(row.id);
    // تُعلَّم منتهية قبل الإعلان حتى لا يتكرر السحب
    db.prepare('UPDATE giveaways SET done = 1 WHERE id = ?').run(id);
    const users = db
      .prepare('SELECT user FROM entries WHERE giveaway = ?')
      .all(id)
      .map((entry) => String(entry.user));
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
