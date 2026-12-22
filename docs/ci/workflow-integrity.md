# سلامة ملفات الـ Workflows (Workflow Integrity)

> الحارس: `.github/workflows/midad-workflow-integrity.yml`
> الفحص: `tools/ci/workflow-integrity-check.mjs`
> الاختبارات: `tests/workflow-integrity.test.mjs`

## الحادثة التي وُلد هذا الحارس بسببها

في **2026-11-21**، كتب الالتزام `323ed15f` («feat(mobile): ship MIDAD Mobile Next v0.5.1») ملف
`.github/workflows/midad-mobile-factory.yml` على الشكل التالي:

```
<المراجعة الحالية، 349 سطرًا> + " || true)" + <8 أسطر شل يتيمة> + <المراجعة السابقة بالكامل>
```

الأثر: الشظية اليتيمة تُنهي كتلة `path: |` مبكرًا، والأسطر التي تليها ليست بنية YAML صالحة أصلًا،
فصار الملف غير قابل للتحليل (unparseable). ولأن GitHub لا يستطيع حتى **بدء** الـ workflow في هذه
الحالة، فكل تشغيلاته المسجّلة (400 تشغيل، 100% منها) فشلت بـ **صفر jobs**، وبقي `main` أحمر بصمت —
لأن كل البوابات القائمة كانت تفحص الكود، ولا بوابة واحدة كانت تفحص ملفات الـ workflows نفسها.

المراجعة السليمة السابقة: `94c2dd217115` (2026-11-09، 343 سطرًا، نسخة واحدة من كل خطوة).

## ما يفحصه الحارس

| القاعدة | ما ترصده |
| --- | --- |
| `STRUCTURE` | سطر بنيوي ليس مدخل mapping ولا عنصر sequence، أو إزاحته فردية (غير متوافقة مع تقليد المسافتين) |
| `BLOCK_SCALAR` | كتلة `path`/`pattern`/`outputs` تحتوي شظايا شل (‏`for`/`done`/`test -s`/`|| true)`…) |
| `DUPLICATE_STEP` | اسم خطوة يتكرّر داخل الوظيفة نفسها |
| `DUPLICATED_BLOCK` | تسلسل خطوات متطابق يتكرّر داخل الوظيفة نفسها (عطل «النصف المكرَّر») |
| `JOB_SHAPE` | وظيفة بلا `runs-on`/`uses`/`steps`، أو خطوة بلا `uses`/`run` |
| `TOP_LEVEL` | مفتاح أعلى غير معروف، أو غياب `name`/`on`/`jobs` |

الحارس **لا يعتمد على أي محلّل YAML خارجي ولا على الشبكة** (Node وحده)، لذلك يعمل في أي runner بلا تثبيت.

## أدلة التحقق (2026-12-23)

- على شجرة `main` قبل الإصلاح: `WORKFLOW_INTEGRITY_SCANNED=74`، `FINDINGS=25`، `exit 1` — كلها في
  `midad-mobile-factory.yml` (‏`STRUCTURE` ×7، `DUPLICATE_STEP` ×16، `DUPLICATED_BLOCK` ×1)، و**صفر**
  نتائج على الملفات الأخرى الـ73 (لا إيجابيات كاذبة).
- على الشجرة المُصلَحة: `SCANNED=75`، `FINDINGS=0`، `exit 0`.
- الاختبارات: `node --test tests/workflow-integrity.test.mjs` → 7/7 ناجحة، منها اختبار يعيد إنتاج
  شكل العطل الحقيقي ويشترط رفضه.

## الاستخدام محليًا

```bash
node tools/ci/workflow-integrity-check.mjs            # يفحص .github/workflows من جذر المستودع
node tools/ci/workflow-integrity-check.mjs --root .    # نفس الشيء صراحةً
node --test tests/workflow-integrity.test.mjs          # اختبارات الانحدار
```

رمز الخروج `0` = سليم، `1` = يوجد خلل (البوابة تفشل مغلقة).

## التتبّع التالي

- ربط الحارس ببوابة الحماية على الفرع الرئيسي (branch protection) بعد اعتماد المالك.
- إضافة مخرجات `WORKFLOW_INTEGRITY_*` إلى تقرير الحوكمة الشهري.
