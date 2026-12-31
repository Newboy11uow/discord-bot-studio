import { registry } from '@dbs/block-registry';
import { pluginBlocks } from '@dbs/plugins';
import type { Locale } from '@dbs/shared';
import * as Blockly from 'blockly/core';

const labels = {
  ar: {
    event_member_join: 'عندما ينضم عضو',
    action_send_message: 'أرسل رسالة %1',
    condition_member: 'إذا كان العضو %1',
    action_give_role: 'أعط العضو رتبة %1',
    action_wait: 'انتظر %1 ثانية',
    event_command: 'عند الأمر / %1',
    action_send_embed: 'أرسل Embed بعنوان %1 ونص %2',
    action_button: 'أرسل زر %1',
    condition_permission: 'إذا لدى العضو صلاحية %1',
    var_set: 'احفظ لـ %1 المتغير %2 = %3',
    var_add: 'زد لـ %1 المتغير %2 بمقدار %3',
    condition_var: 'إذا متغير %1 %2 %3 %4',
    control_repeat: 'كرر %1 مرات',
    control_try: 'حاول، وعند الخطأ',
    control_stop: 'أوقف التدفق',
    function_def: 'دالة %1',
    function_call: 'نفّذ الدالة %1',
    list_add: 'أضف لـ %1 القائمة %2 العنصر %3',
    list_remove: 'احذف لـ %1 من القائمة %2 العنصر %3',
    list_each: 'لكل عنصر لدى %1 في القائمة %2',
    event_member_leave: 'عندما يغادر عضو',
    action_send_channel: 'أرسل في القناة %1 الرسالة %2',
    event_message_delete: 'عندما تُحذف رسالة',
    event_message_edit: 'عندما تُعدّل رسالة',
    event_target_command: 'عند أمر على عضو / %1',
    action_moderate: 'نفّذ %1 (دقائق الإسكات %2)',
    action_ticket_open: 'افتح تذكرة لفريق %1',
    event_text_command: 'عند أمر بنص / %1',
    action_suggest: 'انشر الاقتراح في القناة %1',
    action_poll: 'تصويت: %1 الخيارات %2 المدة %3 ساعة',
    event_message_create: 'عند إرسال رسالة',
    action_give_xp: 'امنح %1 XP كل %2 ثانية، وعند مستوى جديد',
    event_pay_command: 'عند أمر تحويل / %1',
    action_daily: 'امنح مكافأة يومية %1',
    action_transfer: 'حوّل العملات للعضو',
    action_giveaway: 'مسابقة على %1 فائزون %2 لمدة %3 دقيقة',
    action_update_stats: 'حدّث قناة العدد بعنوان %1',
    event_schedule: 'كل %1 دقيقة',
    event_modal_command: 'عند أمر بنموذج / %1 العنوان %2 السؤال %3',
    action_http: 'طلب %1 إلى %2 المحتوى %3 متغير السر %4',
    event_user_menu: 'من قائمة العضو: %1',
    event_message_menu: 'من قائمة الرسالة: %1',
    condition_combine: 'إذا %1 %2 %3',
    notBot: 'ليس بوتاً',
    bot: 'بوتاً',
  },
  en: {
    event_member_join: 'When a member joins',
    action_send_message: 'Send message %1',
    condition_member: 'If the member is %1',
    action_give_role: 'Give the member role %1',
    action_wait: 'Wait %1 seconds',
    event_command: 'On command / %1',
    action_send_embed: 'Send embed titled %1 with text %2',
    action_button: 'Send button %1',
    condition_permission: 'If the member has %1',
    var_set: 'For %1 set %2 = %3',
    var_add: 'For %1 add to %2 amount %3',
    condition_var: 'If variable %1 %2 %3 %4',
    control_repeat: 'Repeat %1 times',
    control_try: 'Try, on error',
    control_stop: 'Stop the flow',
    function_def: 'Function %1',
    function_call: 'Run function %1',
    list_add: 'For %1 add to list %2 item %3',
    list_remove: 'For %1 remove from list %2 item %3',
    list_each: 'For each item of %1 in list %2',
    event_member_leave: 'When a member leaves',
    action_send_channel: 'In channel %1 send %2',
    event_message_delete: 'When a message is deleted',
    event_message_edit: 'When a message is edited',
    event_target_command: 'On member command / %1',
    action_moderate: '%1 (timeout minutes %2)',
    action_ticket_open: 'Open a ticket for team %1',
    event_text_command: 'On text command / %1',
    action_suggest: 'Post suggestion in %1',
    action_poll: 'Poll: %1 answers %2 for %3 hours',
    event_message_create: 'When a message is sent',
    action_give_xp: 'Give %1 XP every %2 seconds, on level up',
    event_pay_command: 'On pay command / %1',
    action_daily: 'Daily reward %1',
    action_transfer: 'Transfer coins to member',
    action_giveaway: 'Giveaway of %1, %2 winners, %3 minutes',
    action_update_stats: 'Update count channel titled %1',
    event_schedule: 'Every %1 minutes',
    event_modal_command: 'On form command / %1 title %2 question %3',
    action_http: '%1 request to %2 body %3 secret variable %4',
    event_user_menu: 'From member menu: %1',
    event_message_menu: 'From message menu: %1',
    condition_combine: 'If %1 %2 %3',
    notBot: 'not a bot',
    bot: 'a bot',
  },
};

export function defineBlocks(locale: Locale) {
  definePluginBlocks(locale);
  const t = labels[locale];
  const link = { previousStatement: null, nextStatement: null };
  const input = (name: 'TEXT' | 'ROLE', text: string) => [{ type: 'field_input', name, text }];
  const menu = (field: string, values: string[], shown = values) => ({
    type: 'field_dropdown',
    name: field,
    options: values.map((v, i) => [shown[i]!, v]),
  });
  const scope = menu(
    'SCOPE',
    ['member', 'guild', 'global'],
    locale === 'ar' ? ['العضو', 'السيرفر', 'الجميع'] : ['member', 'server', 'everyone'],
  );
  const list = { type: 'field_input', name: 'NAME', text: 'items' };
  const item = { type: 'field_input', name: 'VALUE', text: 'a' };
  const fn = { type: 'field_input', name: 'NAME', text: 'greet' };
  const name = { type: 'field_input', name: 'NAME', text: 'count' };
  const checks = ['NOT_BOT', 'BOT', 'Administrator', 'ManageGuild', 'ManageRoles'];
  const checkNames =
    locale === 'ar'
      ? ['ليس بوتاً', 'بوت', 'مدير', 'يدير السيرفر', 'يدير الرتب']
      : ['not a bot', 'a bot', 'administrator', 'manages server', 'manages roles'];
  const defs = [
    { type: 'event_member_join', colour: 45, hat: 'cap', nextStatement: null },
    {
      type: 'action_send_message',
      colour: 230,
      ...link,
      args0: input('TEXT', String(registry.get('action_send_message')!.fields.TEXT!.default)),
    },
    {
      type: 'condition_member',
      colour: 290,
      ...link,
      args0: [
        {
          type: 'field_dropdown',
          name: 'CHECK',
          options: [
            [t.notBot, 'NOT_BOT'],
            [t.bot, 'BOT'],
          ],
        },
      ],
      message1: '%1',
      args1: [{ type: 'input_statement', name: 'THEN' }],
    },
    {
      type: 'action_give_role',
      colour: 160,
      ...link,
      args0: input('ROLE', String(registry.get('action_give_role')!.fields.ROLE!.default)),
    },
    {
      type: 'action_wait',
      colour: 20,
      ...link,
      args0: [{ type: 'field_number', name: 'SECONDS', value: 5, min: 1 }],
    },
    {
      type: 'event_command',
      colour: 45,
      hat: 'cap',
      nextStatement: null,
      args0: [{ type: 'field_input', name: 'NAME', text: 'hello' }],
    },
    {
      type: 'action_send_embed',
      colour: 230,
      ...link,
      args0: [
        { type: 'field_input', name: 'TITLE', text: 'مرحباً' },
        { type: 'field_input', name: 'TEXT', text: 'أهلاً بك' },
      ],
    },
    {
      type: 'action_button',
      colour: 230,
      ...link,
      args0: [{ type: 'field_input', name: 'LABEL', text: 'اضغط' }],
      message1: '%1',
      args1: [{ type: 'input_statement', name: 'THEN' }],
    },
    {
      type: 'condition_permission',
      colour: 290,
      ...link,
      args0: [
        {
          type: 'field_dropdown',
          name: 'PERMISSION',
          options: ['Administrator', 'ManageGuild', 'ManageRoles'].map((p) => [p, p]),
        },
      ],
      message1: '%1',
      args1: [{ type: 'input_statement', name: 'THEN' }],
    },
    {
      type: 'var_set',
      colour: 100,
      ...link,
      args0: [scope, name, { type: 'field_input', name: 'VALUE', text: '0' }],
    },
    {
      type: 'var_add',
      colour: 100,
      ...link,
      args0: [scope, name, { type: 'field_number', name: 'AMOUNT', value: 1 }],
    },
    {
      type: 'condition_var',
      colour: 290,
      ...link,
      args0: [
        scope,
        name,
        menu('OP', ['eq', 'gt', 'lt'], ['=', '>', '<']),
        { type: 'field_input', name: 'VALUE', text: '0' },
      ],
      message1: '%1',
      args1: [{ type: 'input_statement', name: 'THEN' }],
    },
    {
      type: 'control_repeat',
      colour: 120,
      ...link,
      args0: [{ type: 'field_number', name: 'TIMES', value: 3, min: 1, max: 50, precision: 1 }],
      message1: '%1',
      args1: [{ type: 'input_statement', name: 'THEN' }],
    },
    {
      type: 'control_try',
      colour: 0,
      ...link,
      message1: '%1',
      args1: [{ type: 'input_statement', name: 'THEN' }],
    },
    { type: 'control_stop', colour: 0, previousStatement: null },
    { type: 'function_def', colour: 330, hat: 'cap', nextStatement: null, args0: [fn] },
    { type: 'function_call', colour: 330, ...link, args0: [fn] },
    { type: 'list_add', colour: 100, ...link, args0: [scope, list, item] },
    { type: 'list_remove', colour: 100, ...link, args0: [scope, list, item] },
    {
      type: 'list_each',
      colour: 120,
      ...link,
      args0: [scope, list],
      message1: '%1',
      args1: [{ type: 'input_statement', name: 'THEN' }],
    },
    { type: 'event_member_leave', colour: 45, hat: 'cap', nextStatement: null },
    {
      type: 'action_send_channel',
      colour: 230,
      ...link,
      args0: [
        { type: 'field_input', name: 'CHANNEL', text: 'welcome' },
        { type: 'field_input', name: 'TEXT', text: 'أهلاً {user}' },
      ],
    },
    { type: 'event_message_delete', colour: 45, hat: 'cap', nextStatement: null },
    { type: 'event_message_edit', colour: 45, hat: 'cap', nextStatement: null },
    {
      type: 'event_target_command',
      colour: 45,
      hat: 'cap',
      nextStatement: null,
      args0: [{ type: 'field_input', name: 'NAME', text: 'kick' }],
    },
    {
      type: 'action_moderate',
      colour: 0,
      ...link,
      args0: [
        menu(
          'ACTION',
          ['kick', 'ban', 'timeout'],
          locale === 'ar' ? ['طرد', 'حظر', 'إسكات'] : ['Kick', 'Ban', 'Timeout'],
        ),
        { type: 'field_number', name: 'MINUTES', value: 10, min: 1, max: 40320, precision: 1 },
      ],
    },
    {
      type: 'action_ticket_open',
      colour: 200,
      ...link,
      args0: [{ type: 'field_input', name: 'ROLE', text: 'Support' }],
    },
    {
      type: 'event_text_command',
      colour: 45,
      hat: 'cap',
      nextStatement: null,
      args0: [{ type: 'field_input', name: 'NAME', text: 'suggest' }],
    },
    {
      type: 'action_suggest',
      colour: 230,
      ...link,
      args0: [{ type: 'field_input', name: 'CHANNEL', text: 'suggestions' }],
    },
    {
      type: 'action_poll',
      colour: 230,
      ...link,
      args0: [
        { type: 'field_input', name: 'QUESTION', text: '{input}' },
        { type: 'field_input', name: 'ANSWERS', text: 'نعم، لا' },
        { type: 'field_number', name: 'HOURS', value: 24, min: 1, max: 768, precision: 1 },
      ],
    },
    { type: 'event_message_create', colour: 45, hat: 'cap', nextStatement: null },
    {
      type: 'action_give_xp',
      colour: 160,
      ...link,
      args0: [
        { type: 'field_number', name: 'AMOUNT', value: 15, min: 1, max: 1000, precision: 1 },
        { type: 'field_number', name: 'COOLDOWN', value: 60, min: 0, max: 86400, precision: 1 },
      ],
      message1: '%1',
      args1: [{ type: 'input_statement', name: 'THEN' }],
    },
    {
      type: 'event_pay_command',
      colour: 45,
      hat: 'cap',
      nextStatement: null,
      args0: [{ type: 'field_input', name: 'NAME', text: 'pay' }],
    },
    {
      type: 'action_daily',
      colour: 60,
      ...link,
      args0: [
        { type: 'field_number', name: 'AMOUNT', value: 100, min: 1, max: 1000000, precision: 1 },
      ],
    },
    { type: 'action_transfer', colour: 60, ...link },
    {
      type: 'action_giveaway',
      colour: 330,
      ...link,
      args0: [
        { type: 'field_input', name: 'PRIZE', text: '{input}' },
        { type: 'field_number', name: 'WINNERS', value: 1, min: 1, max: 20, precision: 1 },
        { type: 'field_number', name: 'MINUTES', value: 60, min: 1, max: 43200, precision: 1 },
      ],
    },
    {
      type: 'action_update_stats',
      colour: 200,
      ...link,
      args0: [{ type: 'field_input', name: 'PREFIX', text: 'الأعضاء' }],
    },
    {
      type: 'event_schedule',
      colour: 45,
      hat: 'cap',
      nextStatement: null,
      args0: [
        { type: 'field_number', name: 'MINUTES', value: 60, min: 1, max: 43200, precision: 1 },
      ],
    },
    {
      type: 'event_modal_command',
      colour: 45,
      hat: 'cap',
      nextStatement: null,
      args0: [
        { type: 'field_input', name: 'NAME', text: 'feedback' },
        { type: 'field_input', name: 'TITLE', text: 'أرسل رأيك' },
        { type: 'field_input', name: 'LABEL', text: 'اكتب هنا' },
      ],
    },
    {
      type: 'action_http',
      colour: 260,
      ...link,
      args0: [
        menu('METHOD', ['GET', 'POST']),
        { type: 'field_input', name: 'URL', text: 'https://example.com' },
        { type: 'field_input', name: 'BODY', text: '-' },
        { type: 'field_input', name: 'SECRET', text: '-' },
      ],
      message1: '%1',
      args1: [{ type: 'input_statement', name: 'THEN' }],
    },
    {
      type: 'event_user_menu',
      colour: 45,
      hat: 'cap',
      nextStatement: null,
      args0: [{ type: 'field_input', name: 'NAME', text: 'معلومات العضو' }],
    },
    {
      type: 'event_message_menu',
      colour: 45,
      hat: 'cap',
      nextStatement: null,
      args0: [{ type: 'field_input', name: 'NAME', text: 'أبلغ عن الرسالة' }],
    },
    {
      type: 'condition_combine',
      colour: 290,
      ...link,
      args0: [
        menu('A', checks, checkNames),
        menu('JOIN', ['AND', 'OR'], locale === 'ar' ? ['و', 'أو'] : ['and', 'or']),
        menu(
          'B',
          [...checks.slice(3), ...checks.slice(0, 3)],
          [...checkNames.slice(3), ...checkNames.slice(0, 3)],
        ),
      ],
      message1: '%1',
      args1: [{ type: 'input_statement', name: 'THEN' }],
    },
  ] as const;
  for (const def of defs) delete Blockly.Blocks[def.type];
  const withElse = [
    'condition_combine',
    'action_http',
    'condition_member',
    'condition_permission',
    'condition_var',
    'control_try',
  ];
  Blockly.common.defineBlocksWithJsonArray(
    defs.map((d) => ({
      ...d,
      message0: t[d.type],
      ...(withElse.includes(d.type)
        ? {
            message2: locale === 'ar' ? 'وإلا %1' : 'else %1',
            args2: [{ type: 'input_statement', name: 'ELSE' }],
          }
        : {}),
    })),
  );
}

// قطع الإضافات تُبنى من تعريفها، دون قائمة يدوية هنا
function definePluginBlocks(locale: Locale) {
  for (const { definition, label } of pluginBlocks()) {
    delete Blockly.Blocks[definition.type];
    Blockly.common.defineBlocksWithJsonArray([
      {
        type: definition.type,
        colour: 180,
        previousStatement: null,
        nextStatement: null,
        message0: label[locale],
        args0: Object.entries(definition.fields).map(([name, field]) =>
          typeof field.default === 'number'
            ? { type: 'field_number', name, value: field.default }
            : { type: 'field_input', name, text: field.default },
        ),
      },
    ]);
  }
}

export type Category = 'all' | 'event' | 'logic' | 'action';

export function toolbox(locale: Locale, query: string, category: Category = 'all') {
  const q = query.trim().toLowerCase();
  return {
    kind: 'flyoutToolbox',
    contents: registry
      .types()
      .filter((type) => category === 'all' || registry.get(type)!.category === category)
      .filter((type) => {
        const plugin = pluginBlocks().find((p) => p.definition.type === type);
        const label = plugin?.label[locale] ?? labels[locale][type as keyof (typeof labels)['ar']];
        return label.toLowerCase().includes(q);
      })
      .map((type) => ({ kind: 'block', type })),
  };
}
