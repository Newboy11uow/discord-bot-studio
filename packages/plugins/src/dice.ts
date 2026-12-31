import { lit } from '@dbs/compiler';
import { z } from 'zod';
import type { Plugin } from './api';

// مثال: قطعة كاملة في ملف واحد
export const dice: Plugin = {
  id: 'dice',
  blocks: [
    {
      definition: {
        type: 'dice_roll',
        version: 1,
        category: 'action',
        acceptsPrevious: true,
        outputs: ['next'],
        fields: { SIDES: { schema: z.number().int().min(2).max(1000), default: 6 } },
        intents: [],
        docs: { ar: 'يرمي نرداً', en: 'Rolls a die' },
      },
      label: { ar: 'ارمِ نرداً بعدد أوجه %1', en: 'Roll a die with %1 sides' },
      emit: (value) => [
        `await ctx.send({ content: ${lit('🎲 ')} + (1 + Math.floor(Math.random() * ${Number(value('SIDES'))})) });`,
      ],
    },
  ],
};
