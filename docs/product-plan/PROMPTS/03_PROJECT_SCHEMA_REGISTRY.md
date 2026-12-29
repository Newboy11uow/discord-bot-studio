# البرومبت 03 — صيغة المشروع وسجل البلوكات

نفّذ `project-schema` و`block-registry` كحزم مستقلة.

المطلوب:
- Project JSON schema بإصدار واضح.
- تعريف تدفقات وأحداث وبلوكات واتصالات وحقول ومتغيرات ودوال وأنظمة وتكاملات.
- Zod validation.
- معرفات ثابتة للبلوكات وإصدارات Schema.
- Block Registry يسجل category وinputs وoutputs وfields وvalidation وdocumentation وcompiler handler.
- تحقق من توافق أنواع الاتصالات.
- رسائل خطأ موجهة للمستخدم.
- migration framework لإصدارات المشروع.
- اختبارات صحيحة وخاطئة لكل Schema.

لا تجعل Blockly XML هو المصدر الوحيد للحقيقة. أنشئ طبقة تحويل بين Project Schema والمحرر. أضف مثال مشروع JSON محفوظاً داخل `examples/`.
