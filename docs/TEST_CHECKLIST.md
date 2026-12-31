# قائمة الاختبار

## الأوامر
- [ ] `pnpm install && pnpm format`
- [ ] `pnpm exec vitest run -u` ثم راجع ملف snapshot
- [ ] `pnpm lint && pnpm typecheck && pnpm test && pnpm build`
- [ ] CI أخضر، واختبار PostgreSQL ناجح لا متخطى

## الهاتف
- [ ] دليل البداية يظهر ويُغلق
- [ ] سحب قطعة وتركيبها، مع الصوت
- [ ] تحذير القطعة غير المتصلة ينقلك إليها
- [ ] لوحة الإعدادات تعدّل وتنسخ وتحذف
- [ ] القائمة ☰: حفظ وفتح ولغة
- [ ] المشروع باقٍ بعد إغلاق الصفحة

## البوت (سيرفر تجريبي)
- [ ] تصدير ZIP ثم `npm install && npm run build && npm run deploy-commands && npm start`
- [ ] أمر واحد وزر واحد يعملان
- [ ] بعد إعادة التشغيل تبقى المتغيرات

## Docker
- [ ] التشغيل التجريبي يصل إلى `Ready`
- [ ] بعد Ctrl+C لا تبقى حاوية `dbs-test`
