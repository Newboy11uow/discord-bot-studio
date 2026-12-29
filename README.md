# Discord Bot Studio

تطبيق لبناء بوتات Discord بالسحب والتركيب. **الحالة:** المراحل 0–5 مكتوبة، والمرحلة 6 جزئية (جدولة، نماذج، قوائم سياقية، HTTP، PostgreSQL). المرحلتان 7 و8 لم تبدآ.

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
