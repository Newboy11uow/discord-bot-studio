# Discord Bot Studio

تطبيق لبناء بوتات Discord بالسحب والتركيب. **الحالة: المرحلة 4 (الدفعة الأولى) قيد الاختبار** (تصدير ZIP للقطع الحالية).

## المتطلبات
Node.js 22.12 أو أحدث، وpnpm 10 (`corepack enable`).

## التشغيل
```bash
pnpm install
pnpm dev
```

## الفحوص
```bash
pnpm lint && pnpm typecheck && pnpm test && pnpm build
```
إذا أبلغ lint عن تنسيق فقط، شغّل `pnpm format`.
