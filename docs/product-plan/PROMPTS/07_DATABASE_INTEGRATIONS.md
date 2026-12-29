# البرومبت 07 — قواعد البيانات والتكاملات

أضف:
- متغيرات وقوائم دائمة.
- Database abstraction.
- SQLite كخيار افتراضي للمشاريع الصغيرة.
- تصميم موصل PostgreSQL اختياري.
- إنشاء/قراءة/تحديث/حذف.
- migrations.
- HTTP Request blocks.
- JSON response field picker.
- Webhook sender/receiver.
- Headers وQuery وBody.
- timeout وretry محدود وrate limiting.
- Secrets محلية عبر environment variables.

لا تخزن الأسرار داخل Project JSON أو ZIP. لا تعرض حقولاً توهم المستخدم بأن اتصالاً خارجياً آمن دون تحقق. استخدم parameterized queries. أضف اختبارات وفحوصاً للمشاريع المولدة.
