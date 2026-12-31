import type { Locale } from '@dbs/shared';

const text = {
  ar: {
    title: 'ابنِ بوتك في ثلاث خطوات',
    steps: [
      'اسحب قطعة حدث مستديرة الرأس، مثل «عندما ينضم عضو».',
      'ركّب تحتها قطع الأفعال، واضغط أي قطعة لتعديلها.',
      'اضغط ZIP لتنزيل مشروع البوت، ثم اتبع ملف README داخله.',
    ],
    start: 'ابدأ بمثال الترحيب',
    close: 'إغلاق',
  },
  en: {
    title: 'Build your bot in three steps',
    steps: [
      'Drag an event block with a round cap, such as “When a member joins”.',
      'Snap action blocks under it. Tap any block to edit it.',
      'Press ZIP to download the bot project, then follow its README.',
    ],
    start: 'Start with the welcome example',
    close: 'Close',
  },
};

interface Props {
  locale: Locale;
  onStart: () => void;
  onClose: () => void;
}

export function Guide({ locale, onStart, onClose }: Props) {
  const t = text[locale];
  return (
    <section className="panel" aria-label={t.title}>
      <strong>{t.title}</strong>
      <ol>
        {t.steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <div>
        <button onClick={onStart}>{t.start}</button>
        <button onClick={onClose}>{t.close}</button>
      </div>
    </section>
  );
}
