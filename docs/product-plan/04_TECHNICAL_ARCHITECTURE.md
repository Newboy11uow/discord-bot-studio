# 04 — المعمارية التقنية المقترحة

## القرار الموصى به
ابدأ كتطبيق Web/PWA Mobile-first يمكن تغليفه لاحقاً كتطبيق Android/iOS باستخدام Capacitor. هذا يتيح استخدام Blockly ومكتبات الويب الناضجة، مع تجربة لمس مخصصة. لا تبدأ بتطبيق Native منفصل قبل إثبات المحرر.

## التقنيات
- UI: React + TypeScript + Vite.
- Styling: CSS Modules أو Tailwind مع Design Tokens.
- Visual Editor: Blockly مخصص، مع عزل بيانات المشروع عن واجهة Blockly.
- State: Zustand أو Redux Toolkit؛ اختر واحداً ولا تخلط بلا داعٍ.
- Validation: Zod.
- Project format: JSON versioned schema.
- Compiler: TypeScript package مستقل يحول Project AST إلى مشروع Node.js/TypeScript.
- Generated runtime: Node.js + TypeScript + Discord.js (اعتمد إصداراً مستقراً متوافقاً وقت التنفيذ، ولا تثبت رقماً قديماً من هذه الخطة).
- Database in exported bot: SQLite كبداية، مع abstraction لموصل PostgreSQL.
- Tests: Vitest، واختبارات تكامل مع Discord mocks.
- E2E: Playwright.
- Packaging: ZIP عبر مكتبة موثوقة.
- Mobile wrapper لاحقاً: Capacitor.

## هيكل Monorepo المقترح
```text
discord-bot-studio/
  apps/
    editor/                 # React PWA
  packages/
    project-schema/         # تعريف صيغة المشروع والتحقق منها
    block-registry/         # تعريف البلوكات وحقولها وأنواعها
    compiler/               # AST -> generated project
    generated-runtime/      # وحدات التشغيل التي يضمّنها التصدير
    discord-adapter/        # ربط الأحداث والإجراءات بـ Discord.js
    systems/                # الأنظمة الجاهزة
    database/               # abstraction وSQLite
    shared/                 # أنواع ومرافق مشتركة
  templates/
    starter-bot/
  docs/
  examples/
  tests/
  .github/workflows/
  package.json
  pnpm-workspace.yaml
  tsconfig.base.json
  README.md
```

## أهم قرار معماري: صيغة مشروع مستقلة
لا تجعل Workspace XML أو حالة Blockly هي المصدر الوحيد للمشروع.
أنشئ Project Schema مستقلاً، مثلاً:
- project metadata/version.
- bot settings/intents/partials.
- components/systems.
- flows.
- nodes/blocks.
- connections.
- variables/functions.
- database schema.
- assets.
- integrations.
- permissions.
- compiler target.

المحرر يقرأ ويكتب هذه الصيغة. والمترجم يحولها إلى كود. هذا يسمح بتغيير محرر الواجهة مستقبلاً دون خسارة المشاريع.

## محرك التسجيل
كل بلوك يسجل عبر تعريف موحد:
- id وversion.
- category وdisplay metadata.
- inputs/outputs/connection types.
- fields schema.
- validation.
- compiler handler.
- documentation/help.
- test fixtures.

## توليد الكود
استخدم AST أو Code IR ثم مولد TypeScript. لا تبنِ الكود بتجميع سلاسل نصية غير آمنة. لا تستخدم eval أو Function لتشغيل كود المستخدم.
ولّد ملفات منظمة، وليس ملفاً ضخماً واحداً:
- src/index.ts
- src/events/*
- src/commands/*
- src/systems/*
- src/database/*
- src/lib/*
- config/*
- package.json
- .env.example
- README.md

## قابلية التوسع
- كل نظام جاهز عبارة عن مجموعة مكونات وFlows وSchemas قابلة للتركيب.
- الإضافات تستخدم واجهة Plugin محددة وإصدارات.
- لا تسمح للـ Plugin بالوصول غير المقيد إلى أسرار المستخدم.
- أضف capability permissions لكل إضافة.


## خدمة الاختبار المؤقت (Ephemeral Test Runner)

هذه خدمة اختيارية منفصلة عن محرر التطبيق، وليست استضافة إنتاجية.

### السلوك المطلوب
- زر واضح: «تشغيل للتجربة».
- قبل البدء، يعرض التطبيق ما سيتم تشغيله، مدة الجلسة، والموارد/الحدود.
- يطلب توكن البوت من المستخدم بشكل آمن عند الحاجة. لا يُخزن في Project JSON أو ZIP أو Git.
- يرسل التطبيق نسخة المشروع المصدّر/حزمة بناء إلى خدمة الاختبار عبر قناة آمنة.
- تنشئ الخدمة Sandbox/Container معزولاً لكل جلسة، وتشغل المشروع بحدود CPU وRAM والوقت والشبكة.
- تعرض الحالة: جاري التحضير، يعمل، فشل، انتهت المدة، تم الإيقاف.
- تعرض سجلات تشغيل منقّحة من الأسرار، وأخطاء واضحة.
- زر «إيقاف التجربة» ينهي العملية فوراً.
- حد زمني تلقائي للجلسة، وحد أقصى للاستهلاك، ومنع تشغيل عدة جلسات بلا ضوابط.
- عند انتهاء الجلسة: أوقف العملية، ألغِ بيانات الاعتماد المؤقتة، واحذف مساحة العمل المؤقتة وفق سياسة احتفاظ قصيرة ومعلنة.
- لا توجد إعادة تشغيل تلقائية، ولا جدولة دائمة، ولا ضمان uptime.

### معمارية مقترحة
- `apps/test-runner-api`: API لإنشاء جلسة، الاستعلام عن حالتها، إيقافها، وجلب سجلاتها.
- `packages/test-runner-client`: عميل يتواصل معه المحرر.
- `services/runner-worker`: عامل ينشئ Sandbox/Container لكل جلسة.
- `packages/runner-protocol`: أنواع ورسائل وحالات الجلسة.
- طابور مهام وحدود معدل.
- قاعدة بيانات صغيرة لتتبع metadata الجلسات فقط، لا تخزين التوكنات كنص صريح.
- مزود تشغيل حاويات معزولة؛ اختَر المزود بعد مقارنة السعر، حدود التشغيل، مناطق البيانات، وسياسة حذف الموارد.

### أمن إلزامي
- لا تشغّل مشاريع المستخدم في نفس عملية API أو على نفس صلاحياتها.
- لا تستخدم `eval` داخل المحرر أو خادم API.
- شغّل كل مشروع في حاوية/VM معزولة ومحدودة.
- امنع الوصول إلى Docker socket أو ملفات المضيف أو metadata endpoints.
- قيّد الشبكة الصادرة قدر الإمكان، وامنع الوصول إلى الشبكات الداخلية والخاصة.
- لا تعرض التوكن في logs أو traces أو crash reports.
- مرّر الأسرار عبر secret injection مؤقت، وليس ضمن ملفات المشروع.
- لا تحفظ التوكن بعد نهاية الجلسة، وامسحه عند الإيقاف أو انتهاء المهلة.
- طبّق مصادقة المستخدم، حدود معدل، حصص استخدام، ومنع إساءة الاستخدام.
- أظهر للمستخدم أن التوكن سيُستخدم لتوصيل البوت بـ Discord أثناء الاختبار، وأنه يستطيع تدويره من Discord Developer Portal إذا اشتبه بتسربه.
- لا تجعل تشغيل الاختبار عاماً أو قابلاً للتحويل إلى خدمة استضافة مستمرة.

### قرار إطلاق
ابدأ بنموذج محلي للمطورين باستخدام Docker في بيئة التطوير، ثم نفّذ مزود تشغيل سحابي مؤقت بعد مراجعة الأمان والتكلفة. لا تضع زر تشغيل فعلياً في الواجهة قبل وجود Sandbox حقيقي واختبارات إيقاف/انتهاء المهلة.
