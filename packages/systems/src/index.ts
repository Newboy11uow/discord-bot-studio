import type { EditorBlock, EditorState } from '@dbs/project-schema';

// النظام قطع عادية من السجل نفسه، بمعرّفات ثابتة تمنع تكراره
function flow(key: string, event: string, y: number, actions: EditorBlock[]): EditorBlock {
  for (let i = actions.length - 1; i > 0; i--) actions[i - 1]!.next = { block: actions[i]! };
  return {
    id: `sys-welcome-${key}`,
    type: event,
    x: 40,
    y,
    next: {
      block: {
        id: `sys-welcome-${key}-check`,
        type: 'condition_member',
        collapsed: true,
        fields: { CHECK: 'NOT_BOT' },
        inputs: { THEN: { block: actions[0]! } },
      },
    },
  };
}

const message = (id: string, CHANNEL: string, TEXT: string): EditorBlock => ({
  id: `sys-welcome-${id}`,
  type: 'action_send_channel',
  fields: { CHANNEL, TEXT },
});

export function welcomeSystem(): EditorState {
  return {
    blocks: {
      languageVersion: 0,
      blocks: [
        flow('join', 'event_member_join', 40, [
          message('hello', 'welcome', 'أهلاً {user} في {server}'),
          { id: 'sys-welcome-role', type: 'action_give_role', fields: { ROLE: 'Member' } },
        ]),
        flow('leave', 'event_member_leave', 240, [message('bye', 'goodbye', 'وداعاً {user}')]),
      ],
    },
  };
}

export function loggingSystem(): EditorState {
  const rows = [
    ['join', 'event_member_join', 'انضم {user}'],
    ['leave', 'event_member_leave', 'غادر {user}'],
    ['delete', 'event_message_delete', 'حذفت رسالة لـ {user} في {channel}'],
    ['edit', 'event_message_edit', 'عدّل {user} رسالة في {channel}'],
  ] as const;
  return {
    blocks: {
      languageVersion: 0,
      blocks: rows.map(([key, type, TEXT], i) => ({
        id: `sys-logging-${key}`,
        type,
        x: 420,
        y: 40 + i * 130,
        next: {
          block: {
            id: `sys-logging-${key}-send`,
            type: 'action_send_channel',
            fields: { CHANNEL: 'logs', TEXT },
          },
        },
      })),
    },
  };
}

export function moderationSystem(): EditorState {
  const rows = [
    ['kick', 'تم طرد {target}. السبب: {reason}'],
    ['ban', 'تم حظر {target}. السبب: {reason}'],
    ['timeout', 'تم إسكات {target} مؤقتاً. السبب: {reason}'],
  ] as const;
  return {
    blocks: {
      languageVersion: 0,
      blocks: rows.map(([key, TEXT], i) => ({
        id: `sys-mod-${key}`,
        type: 'event_target_command',
        x: 800,
        y: 40 + i * 200,
        fields: { NAME: key },
        next: {
          block: {
            id: `sys-mod-${key}-act`,
            type: 'action_moderate',
            fields: { ACTION: key, MINUTES: 10 },
            next: {
              block: { id: `sys-mod-${key}-reply`, type: 'action_send_message', fields: { TEXT } },
            },
          },
        },
      })),
    },
  };
}

export function ticketSystem(): EditorState {
  return {
    blocks: {
      languageVersion: 0,
      blocks: [
        {
          id: 'sys-ticket-panel',
          type: 'event_command',
          x: 1180,
          y: 40,
          fields: { NAME: 'ticket-panel' },
          next: {
            block: {
              id: 'sys-ticket-admin',
              type: 'condition_permission',
              fields: { PERMISSION: 'ManageGuild' },
              inputs: {
                THEN: {
                  block: {
                    id: 'sys-ticket-button',
                    type: 'action_button',
                    fields: { LABEL: 'فتح تذكرة' },
                    inputs: {
                      THEN: {
                        block: {
                          id: 'sys-ticket-open',
                          type: 'action_ticket_open',
                          fields: { ROLE: 'Support' },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      ],
    },
  };
}

export function pollSystem(): EditorState {
  return {
    blocks: {
      languageVersion: 0,
      blocks: [
        {
          id: 'sys-poll-suggest',
          type: 'event_text_command',
          x: 1560,
          y: 40,
          fields: { NAME: 'suggest' },
          next: {
            block: {
              id: 'sys-poll-post',
              type: 'action_suggest',
              fields: { CHANNEL: 'suggestions' },
              next: {
                block: {
                  id: 'sys-poll-thanks',
                  type: 'action_send_message',
                  fields: { TEXT: 'وصل اقتراحك، شكراً {user}' },
                },
              },
            },
          },
        },
        {
          id: 'sys-poll-command',
          type: 'event_text_command',
          x: 1560,
          y: 300,
          fields: { NAME: 'poll' },
          next: {
            block: {
              id: 'sys-poll-admin',
              type: 'condition_permission',
              fields: { PERMISSION: 'ManageGuild' },
              inputs: {
                THEN: {
                  block: {
                    id: 'sys-poll-create',
                    type: 'action_poll',
                    fields: { QUESTION: '{input}', ANSWERS: 'نعم، لا', HOURS: 24 },
                  },
                },
              },
            },
          },
        },
      ],
    },
  };
}

export function verificationSystem(): EditorState {
  const give: EditorBlock = {
    id: 'sys-verify-role',
    type: 'action_give_role',
    fields: { ROLE: 'Verified' },
    next: {
      block: {
        id: 'sys-verify-done',
        type: 'action_send_message',
        fields: { TEXT: 'تم التحقق، أهلاً {user}' },
      },
    },
  };
  return {
    blocks: {
      languageVersion: 0,
      blocks: [
        {
          id: 'sys-verify-panel',
          type: 'event_command',
          x: 1940,
          y: 40,
          fields: { NAME: 'verify-panel' },
          next: {
            block: {
              id: 'sys-verify-admin',
              type: 'condition_permission',
              fields: { PERMISSION: 'ManageGuild' },
              inputs: {
                THEN: {
                  block: {
                    id: 'sys-verify-button',
                    type: 'action_button',
                    fields: { LABEL: 'تحقق' },
                    inputs: { THEN: { block: give } },
                  },
                },
              },
            },
          },
        },
      ],
    },
  };
}

export function xpSystem(): EditorState {
  return {
    blocks: {
      languageVersion: 0,
      blocks: [
        {
          id: 'sys-xp-message',
          type: 'event_message_create',
          x: 2320,
          y: 40,
          next: {
            block: {
              id: 'sys-xp-give',
              type: 'action_give_xp',
              fields: { AMOUNT: 15, COOLDOWN: 60 },
              inputs: {
                THEN: {
                  block: {
                    id: 'sys-xp-levelup',
                    type: 'action_send_message',
                    fields: { TEXT: '{user} وصل للمستوى {member.level}' },
                  },
                },
              },
            },
          },
        },
        {
          id: 'sys-xp-rank',
          type: 'event_command',
          x: 2320,
          y: 300,
          fields: { NAME: 'rank' },
          next: {
            block: {
              id: 'sys-xp-show',
              type: 'action_send_message',
              fields: { TEXT: 'مستواك {member.level} ونقاطك {member.xp}' },
            },
          },
        },
      ],
    },
  };
}

export function economySystem(): EditorState {
  const command = (
    key: string,
    type: string,
    y: number,
    block: Omit<EditorBlock, 'id'>,
  ): EditorBlock => ({
    id: `sys-eco-${key}`,
    type,
    x: 2700,
    y,
    fields: { NAME: key },
    next: { block: { id: `sys-eco-${key}-act`, ...block } },
  });
  const say = (TEXT: string) => ({ type: 'action_send_message', fields: { TEXT } });
  return {
    blocks: {
      languageVersion: 0,
      blocks: [
        command('balance', 'event_command', 40, say('رصيدك {member.coins}')),
        command('daily', 'event_command', 200, { type: 'action_daily', fields: { AMOUNT: 100 } }),
        command('pay', 'event_pay_command', 360, {
          type: 'action_transfer',
          next: { block: { id: 'sys-eco-pay-done', ...say('حولت {amount} إلى {target}') } },
        }),
      ],
    },
  };
}

export function giveawaySystem(): EditorState {
  return {
    blocks: {
      languageVersion: 0,
      blocks: [
        {
          id: 'sys-giveaway-command',
          type: 'event_text_command',
          x: 3080,
          y: 40,
          fields: { NAME: 'giveaway' },
          next: {
            block: {
              id: 'sys-giveaway-admin',
              type: 'condition_permission',
              fields: { PERMISSION: 'ManageGuild' },
              inputs: {
                THEN: {
                  block: {
                    id: 'sys-giveaway-start',
                    type: 'action_giveaway',
                    fields: { PRIZE: '{input}', WINNERS: 1, MINUTES: 60 },
                  },
                },
              },
            },
          },
        },
      ],
    },
  };
}

export function statsSystem(): EditorState {
  const update = (key: string) => ({
    id: `sys-stats-${key}-update`,
    type: 'action_update_stats',
    fields: { PREFIX: 'الأعضاء' },
  });
  return {
    blocks: {
      languageVersion: 0,
      blocks: [
        {
          id: 'sys-stats-show',
          type: 'event_command',
          x: 3460,
          y: 40,
          fields: { NAME: 'stats' },
          next: {
            block: {
              id: 'sys-stats-reply',
              type: 'action_send_message',
              fields: { TEXT: 'الأعضاء {members} | القنوات {channels} | الرتب {roles}' },
            },
          },
        },
        {
          id: 'sys-stats-setup',
          type: 'event_command',
          x: 3460,
          y: 200,
          fields: { NAME: 'stats-setup' },
          next: {
            block: {
              id: 'sys-stats-admin',
              type: 'condition_permission',
              fields: { PERMISSION: 'ManageGuild' },
              inputs: { THEN: { block: update('setup') } },
            },
          },
        },
        {
          id: 'sys-stats-join',
          type: 'event_member_join',
          x: 3460,
          y: 380,
          next: { block: update('join') },
        },
        {
          id: 'sys-stats-leave',
          type: 'event_member_leave',
          x: 3460,
          y: 500,
          next: { block: update('leave') },
        },
      ],
    },
  };
}
