import { z } from 'zod';

export type Slot = 'next' | 'then' | 'else';
export interface Message {
  ar: string;
  en: string;
}
export interface FieldDefinition {
  schema: z.ZodType<string | number>;
  default: string | number;
}
export interface BlockDefinition {
  type: string;
  version: number;
  category: 'event' | 'logic' | 'action';
  acceptsPrevious: boolean; // مدخل القطعة
  outputs: readonly Slot[];
  fields: Record<string, FieldDefinition>;
  intents: readonly string[];
  needsMember?: boolean;
  docs: Message;
}

export function createRegistry(definitions: readonly BlockDefinition[]) {
  const map = new Map<string, BlockDefinition>();
  for (const d of definitions) {
    if (map.has(d.type)) throw new Error(`Duplicate block: ${d.type}`);
    map.set(d.type, d);
  }
  return {
    get: (type: string) => map.get(type),
    register(d: BlockDefinition) {
      if (map.has(d.type)) throw new Error(`Duplicate block: ${d.type}`);
      map.set(d.type, d);
    },
    types: () => [...map.keys()],
    canConnect(from: string, slot: string, to: string): boolean {
      return !!map.get(from)?.outputs.some((s) => s === slot) && !!map.get(to)?.acceptsPrevious;
    },
  };
}
export type Registry = ReturnType<typeof createRegistry>;

const text = (value: string, max: number): FieldDefinition => ({
  schema: z.string().min(1).max(max),
  default: value,
});
const action = {
  version: 1,
  category: 'action',
  acceptsPrevious: true,
  outputs: ['next'],
  intents: [],
} as const;

const scope: FieldDefinition = { schema: z.enum(['member', 'guild', 'global']), default: 'member' };
const num = (value: number, min: number, max: number): FieldDefinition => ({
  schema: z.number().min(min).max(max),
  default: value,
});
const block = (
  type: string,
  fields: Record<string, FieldDefinition>,
  outputs: readonly Slot[],
  ar: string,
  en: string,
): BlockDefinition => ({ ...action, type, category: 'logic', fields, outputs, docs: { ar, en } });

const check = (value: string): FieldDefinition => ({
  schema: z.enum(['NOT_BOT', 'BOT', 'Administrator', 'ManageGuild', 'ManageRoles']),
  default: value,
});

export const registry = createRegistry([
  {
    ...action,
    type: 'condition_combine',
    category: 'logic',
    outputs: ['next', 'then', 'else'],
    fields: {
      A: check('NOT_BOT'),
      JOIN: { schema: z.enum(['AND', 'OR']), default: 'AND' },
      B: check('ManageGuild'),
    },
    docs: { ar: 'يجمع شرطين بـ «و» أو «أو»', en: 'Combines two checks' },
  },
  {
    type: 'event_user_menu',
    version: 1,
    category: 'event',
    acceptsPrevious: false,
    outputs: ['next'],
    fields: { NAME: text('معلومات العضو', 32) },
    intents: [],
    docs: { ar: 'أمر على عضو من القائمة', en: 'User context menu' },
  },
  {
    type: 'event_message_menu',
    version: 1,
    category: 'event',
    acceptsPrevious: false,
    outputs: ['next'],
    fields: { NAME: text('أبلغ عن الرسالة', 32) },
    intents: [],
    docs: { ar: 'أمر على رسالة من القائمة', en: 'Message context menu' },
  },
  {
    ...action,
    type: 'action_http',
    outputs: ['next', 'then', 'else'],
    fields: {
      METHOD: { schema: z.enum(['GET', 'POST']), default: 'GET' },
      URL: {
        schema: z
          .string()
          .max(500)
          .regex(/^https:\/\/[^\s@{}]+$/),
        default: 'https://example.com',
      },
      BODY: text('-', 1500),
      // اسم متغير بيئة فقط، والبادئة تمنع تسريب توكن البوت
      SECRET: {
        schema: z.string().regex(/^(-|HTTP_SECRET_[A-Z0-9_]{1,40})$/),
        default: '-',
      },
    },
    docs: { ar: 'طلب HTTPS إلى خدمة خارجية', en: 'HTTPS request' },
  },
  {
    type: 'event_modal_command',
    version: 1,
    category: 'event',
    acceptsPrevious: false,
    outputs: ['next'],
    fields: {
      NAME: text('feedback', 32),
      TITLE: text('أرسل رأيك', 45),
      LABEL: text('اكتب هنا', 45),
    },
    intents: [],
    docs: { ar: 'أمر يفتح نموذجاً', en: 'Command that opens a form' },
  },
  {
    type: 'event_schedule',
    version: 1,
    category: 'event',
    acceptsPrevious: false,
    outputs: ['next'],
    fields: { MINUTES: { schema: z.number().int().min(1).max(43200), default: 60 } },
    intents: [],
    docs: { ar: 'يتكرر كل عدد من الدقائق', en: 'Runs every few minutes' },
  },
  {
    ...action,
    type: 'action_update_stats',
    fields: { PREFIX: text('الأعضاء', 50) },
    docs: { ar: 'يحدّث قناة عدد الأعضاء', en: 'Updates the member count channel' },
  },
  {
    ...action,
    type: 'action_giveaway',
    fields: {
      PRIZE: text('{input}', 200),
      WINNERS: { schema: z.number().int().min(1).max(20), default: 1 },
      MINUTES: { schema: z.number().int().min(1).max(43200), default: 60 },
    },
    docs: { ar: 'يبدأ مسابقة بزر مشاركة', en: 'Starts a giveaway' },
  },
  {
    type: 'event_pay_command',
    version: 1,
    category: 'event',
    acceptsPrevious: false,
    outputs: ['next'],
    fields: { NAME: text('pay', 32) },
    intents: [],
    docs: { ar: 'أمر بعضو ومبلغ', en: 'Command with member and amount' },
  },
  {
    ...action,
    type: 'action_daily',
    fields: { AMOUNT: { schema: z.number().int().min(1).max(1000000), default: 100 } },
    docs: { ar: 'مكافأة كل 24 ساعة', en: 'Daily reward' },
  },
  {
    ...action,
    type: 'action_transfer',
    fields: {},
    docs: { ar: 'يحول عملات', en: 'Transfers coins' },
  },
  {
    type: 'event_message_create',
    version: 1,
    category: 'event',
    acceptsPrevious: false,
    outputs: ['next'],
    fields: {},
    intents: ['GuildMessages'],
    docs: { ar: 'يبدأ عند إرسال رسالة', en: 'Message sent' },
  },
  {
    ...action,
    type: 'action_give_xp',
    outputs: ['next', 'then'],
    fields: {
      AMOUNT: { schema: z.number().int().min(1).max(1000), default: 15 },
      COOLDOWN: { schema: z.number().int().min(0).max(86400), default: 60 },
    },
    docs: {
      ar: 'يمنح XP وينفذ ما بداخله عند مستوى جديد',
      en: 'Grants XP; runs inner blocks on level up',
    },
  },
  {
    type: 'event_text_command',
    version: 1,
    category: 'event',
    acceptsPrevious: false,
    outputs: ['next'],
    fields: { NAME: text('suggest', 32) },
    intents: [],
    docs: { ar: 'أمر يقبل نصاً', en: 'Command with a text option' },
  },
  {
    ...action,
    type: 'action_suggest',
    fields: { CHANNEL: text('suggestions', 100) },
    docs: { ar: 'ينشر اقتراحاً للتصويت', en: 'Posts a suggestion' },
  },
  {
    ...action,
    type: 'action_poll',
    fields: {
      QUESTION: text('{input}', 300),
      ANSWERS: {
        schema: z.string().refine((v) => {
          const list = v.split(/[,،]/).map((a) => a.trim());
          return list.length >= 2 && list.length <= 10 && list.every((a) => a && a.length <= 55);
        }),
        default: 'نعم، لا',
      },
      HOURS: { schema: z.number().int().min(1).max(768), default: 24 },
    },
    docs: { ar: 'ينشئ تصويت Discord', en: 'Creates a Discord poll' },
  },
  {
    ...action,
    type: 'action_ticket_open',
    fields: { ROLE: text('Support', 100) },
    docs: { ar: 'يفتح تذكرة خاصة', en: 'Opens a private ticket' },
  },
  {
    type: 'event_target_command',
    version: 1,
    category: 'event',
    acceptsPrevious: false,
    outputs: ['next'],
    fields: { NAME: text('kick', 32) },
    intents: [],
    docs: { ar: 'أمر يستهدف عضواً', en: 'Command that targets a member' },
  },
  {
    ...action,
    type: 'action_moderate',
    fields: {
      ACTION: { schema: z.enum(['kick', 'ban', 'timeout']), default: 'kick' },
      MINUTES: { schema: z.number().min(1).max(40320), default: 10 },
    },
    docs: { ar: 'طرد أو حظر أو إسكات مؤقت', en: 'Kick, ban or timeout' },
  },
  {
    type: 'event_message_delete',
    version: 1,
    category: 'event',
    acceptsPrevious: false,
    outputs: ['next'],
    fields: {},
    intents: ['GuildMessages'],
    docs: { ar: 'يبدأ عند حذف رسالة', en: 'Message deleted' },
  },
  {
    type: 'event_message_edit',
    version: 1,
    category: 'event',
    acceptsPrevious: false,
    outputs: ['next'],
    fields: {},
    intents: ['GuildMessages'],
    docs: { ar: 'يبدأ عند تعديل رسالة', en: 'Message edited' },
  },
  {
    type: 'event_member_leave',
    version: 1,
    category: 'event',
    acceptsPrevious: false,
    outputs: ['next'],
    fields: {},
    intents: ['GuildMembers'],
    docs: { ar: 'يبدأ عند مغادرة عضو', en: 'Starts when a member leaves' },
  },
  {
    ...action,
    type: 'action_send_channel',
    fields: { CHANNEL: text('welcome', 100), TEXT: text('أهلاً {user}', 2000) },
    docs: { ar: 'يرسل رسالة إلى قناة محددة', en: 'Sends to a named channel' },
  },
  {
    type: 'function_def',
    version: 1,
    category: 'event',
    acceptsPrevious: false,
    outputs: ['next'],
    fields: { NAME: text('greet', 50) },
    intents: [],
    docs: { ar: 'يعرّف دالة', en: 'Defines a function' },
  },
  block('function_call', { NAME: text('greet', 50) }, ['next'], 'يستدعي دالة', 'Calls a function'),
  block(
    'list_add',
    { SCOPE: scope, NAME: text('items', 50), VALUE: text('a', 200) },
    ['next'],
    'يضيف لقائمة',
    'Adds to a list',
  ),
  block(
    'list_remove',
    { SCOPE: scope, NAME: text('items', 50), VALUE: text('a', 200) },
    ['next'],
    'يحذف من قائمة',
    'Removes from a list',
  ),
  block(
    'list_each',
    { SCOPE: scope, NAME: text('items', 50) },
    ['next', 'then'],
    'يمر على القائمة',
    'Loops over a list',
  ),
  block(
    'var_set',
    { SCOPE: scope, NAME: text('count', 50), VALUE: text('0', 200) },
    ['next'],
    'يحفظ قيمة',
    'Stores a value',
  ),
  block(
    'var_add',
    { SCOPE: scope, NAME: text('count', 50), AMOUNT: num(1, -1e9, 1e9) },
    ['next'],
    'يزيد رقماً',
    'Adds to a number',
  ),
  block(
    'condition_var',
    {
      SCOPE: scope,
      NAME: text('count', 50),
      OP: { schema: z.enum(['eq', 'gt', 'lt']), default: 'eq' },
      VALUE: text('0', 200),
    },
    ['next', 'then', 'else'],
    'يقارن متغيراً',
    'Compares a variable',
  ),
  block('control_repeat', { TIMES: num(3, 1, 50) }, ['next', 'then'], 'يكرر', 'Repeats'),
  block('control_try', {}, ['next', 'then', 'else'], 'يعالج الخطأ', 'Handles errors'),
  block('control_stop', {}, [], 'يوقف التدفق', 'Stops the flow'),
  {
    type: 'event_member_join',
    version: 1,
    category: 'event',
    acceptsPrevious: false,
    outputs: ['next'],
    fields: {},
    intents: ['GuildMembers'],
    docs: { ar: 'يبدأ عند انضمام عضو', en: 'Starts when a member joins' },
  },
  {
    type: 'event_command',
    version: 1,
    category: 'event',
    acceptsPrevious: false,
    outputs: ['next'],
    fields: { NAME: text('hello', 32) },
    intents: [],
    docs: { ar: 'يبدأ عند استخدام أمر Slash', en: 'Starts on a slash command' },
  },
  {
    ...action,
    type: 'action_send_embed',
    fields: { TITLE: text('مرحباً', 256), TEXT: text('أهلاً بك', 4000) },
    docs: { ar: 'يرسل Embed', en: 'Sends an embed' },
  },
  {
    ...action,
    type: 'action_button',
    outputs: ['next', 'then'],
    fields: { LABEL: text('اضغط', 80) },
    docs: { ar: 'يرسل زراً وينفذ ما بداخله عند الضغط', en: 'Sends a button' },
  },
  {
    ...action,
    type: 'condition_permission',
    category: 'logic',
    outputs: ['next', 'then', 'else'],
    fields: {
      PERMISSION: {
        schema: z.enum(['Administrator', 'ManageGuild', 'ManageRoles']),
        default: 'Administrator',
      },
    },
    docs: { ar: 'يتحقق من صلاحية العضو', en: 'Checks a member permission' },
  },
  {
    ...action,
    type: 'action_send_message',
    fields: { TEXT: text('أهلاً بك', 2000) },
    docs: { ar: 'يرسل رسالة', en: 'Sends a message' },
  },
  {
    ...action,
    type: 'condition_member',
    category: 'logic',
    outputs: ['next', 'then', 'else'],
    fields: { CHECK: { schema: z.enum(['NOT_BOT', 'BOT']), default: 'NOT_BOT' } },
    docs: { ar: 'يتحقق من نوع العضو', en: 'Checks the member type' },
  },
  {
    ...action,
    type: 'action_give_role',
    fields: { ROLE: text('Member', 100) },
    docs: { ar: 'يعطي العضو رتبة', en: 'Gives the member a role' },
  },
  {
    ...action,
    type: 'action_wait',
    fields: { SECONDS: { schema: z.number().min(1).max(86400), default: 5 } },
    docs: { ar: 'ينتظر قبل المتابعة', en: 'Waits before continuing' },
  },
]);
