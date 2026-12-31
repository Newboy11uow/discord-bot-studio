import type { Locale } from '@dbs/shared';

const labels: Record<string, [ar: string, en: string]> = {
  NAME: ['الاسم', 'Name'],
  TEXT: ['النص', 'Text'],
  TITLE: ['العنوان', 'Title'],
  LABEL: ['نص الزر أو الحقل', 'Label'],
  CHANNEL: ['القناة', 'Channel'],
  ROLE: ['الرتبة', 'Role'],
  SECONDS: ['الثواني', 'Seconds'],
  CHECK: ['الشرط', 'Check'],
  PERMISSION: ['الصلاحية', 'Permission'],
  SCOPE: ['النطاق', 'Scope'],
  VALUE: ['القيمة', 'Value'],
  AMOUNT: ['المقدار', 'Amount'],
  OP: ['المقارنة', 'Comparison'],
  TIMES: ['عدد المرات', 'Times'],
  MINUTES: ['الدقائق', 'Minutes'],
  ACTION: ['الإجراء', 'Action'],
  QUESTION: ['السؤال', 'Question'],
  ANSWERS: ['الخيارات', 'Answers'],
  HOURS: ['الساعات', 'Hours'],
  PRIZE: ['الجائزة', 'Prize'],
  WINNERS: ['عدد الفائزين', 'Winners'],
  A: ['الشرط الأول', 'First check'],
  JOIN: ['الربط', 'Join'],
  B: ['الشرط الثاني', 'Second check'],
  PREFIX: ['عنوان القناة', 'Channel title'],
  METHOD: ['نوع الطلب', 'Method'],
  URL: ['الرابط', 'URL'],
  BODY: ['المحتوى', 'Body'],
  SECRET: ['متغير السر', 'Secret variable'],
  COOLDOWN: ['فترة الانتظار', 'Cooldown'],
  SIDES: ['عدد الأوجه', 'Sides'],
};

export const fieldLabel = (name: string, locale: Locale): string =>
  labels[name]?.[locale === 'ar' ? 0 : 1] ?? name;
