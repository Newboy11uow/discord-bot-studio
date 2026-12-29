import { BLOCKS } from '@dbs/project-schema';
import type { Locale } from '@dbs/shared';
import * as Blockly from 'blockly/core';

const labels = {
  ar: {
    event_member_join: 'عندما ينضم عضو',
    action_send_message: 'أرسل رسالة %1',
    condition_member: 'إذا كان العضو %1',
    action_give_role: 'أعط العضو رتبة %1',
    action_wait: 'انتظر %1 ثانية',
    notBot: 'ليس بوتاً',
    bot: 'بوتاً',
  },
  en: {
    event_member_join: 'When a member joins',
    action_send_message: 'Send message %1',
    condition_member: 'If the member is %1',
    action_give_role: 'Give the member role %1',
    action_wait: 'Wait %1 seconds',
    notBot: 'not a bot',
    bot: 'a bot',
  },
};

export function defineBlocks(locale: Locale) {
  const t = labels[locale];
  const link = { previousStatement: null, nextStatement: null };
  const input = (name: 'TEXT' | 'ROLE', text: string) => [{ type: 'field_input', name, text }];
  const defs = [
    { type: 'event_member_join', colour: 45, hat: 'cap', nextStatement: null },
    {
      type: 'action_send_message',
      colour: 230,
      ...link,
      args0: input('TEXT', BLOCKS.action_send_message.TEXT),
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
      args0: input('ROLE', BLOCKS.action_give_role.ROLE),
    },
    {
      type: 'action_wait',
      colour: 20,
      ...link,
      args0: [{ type: 'field_number', name: 'SECONDS', value: 5, min: 1 }],
    },
  ] as const;
  for (const def of defs) delete Blockly.Blocks[def.type];
  Blockly.common.defineBlocksWithJsonArray(defs.map((d) => ({ ...d, message0: t[d.type] })));
}

export function toolbox(locale: Locale, query: string) {
  const q = query.trim().toLowerCase();
  return {
    kind: 'flyoutToolbox',
    contents: Object.keys(BLOCKS)
      .filter((type) => labels[locale][type as keyof typeof BLOCKS].toLowerCase().includes(q))
      .map((type) => ({ kind: 'block', type })),
  };
}
