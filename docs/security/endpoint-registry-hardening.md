# MIDAD — تسجيل قرار: تقوية مراجع نقاط النهاية (ADR)

- **التاريخ:** 2026-12-22
- **الفرع:** `fix/endpoint-ref-hardening`
- **النوع:** أمان دفاعي / ضبط معماري (defensive hardening, read-only audit first)
- **الحالة:** VERIFIED محليًا — بانتظار قرار الدمج البشري إلى `main`

## 1. المشكلة (Finding)

كان المرجع المهجور لمشروع Supabase `froegigfmpmvtecztfb` (19 حرفًا) لا يزال مذكورًا في أربعة ملفات.
هذا المرجع هو **مقطع نصي (substring)** من المرجع السليم `froegigfmpmvtecztfbf` (20 حرفًا)، ولذلك
فإن أي مطابقة نصية جزئية تخلط بينهما، وأي طلب يتوجّه إلى المضيف المهجور لا يُحلّ أصلًا.

**الدليل (DNS):**

| المضيف | النتيجة |
| --- | --- |
| `froegigfmpmvtecztfb.supabase.co` | NXDOMAIN (لا يُحلّ) |
| `froegigfmpmvtecztfbf.supabase.co` | 104.18.38.10، 172.64.149.246 |

## 2. الإصلاح (Fix)

استبدال نصي دقيق فقط (byte-exact replacement) بلا أي تغيير في السلوك التشغيلي، في الملفات:

- `midad-live-status.js` — ثابت نقطة النهاية `API`
- `mobile/web/omni-agent.html`
- `tools/midad-miner-sensor/midad_miner_probe.py`
- `supabase/functions/telegram_bot/index.ts`

**بصمات sha256 (أول 16 خانة) وحجم الملف:**

| الملف | قبل | بعد | البايتات |
| --- | --- | --- | --- |
| `midad-live-status.js` | `1ba6573cf1ca2087` | `573312cf337cdcee` | 4538 → 4539 |
| `mobile/web/omni-agent.html` | `e4a8f4eebbc7b61a` | `0575701bb4b464d0` | 19759 → 19761 |
| `tools/midad-miner-sensor/midad_miner_probe.py` | `cdea093d6f2e1c10` | `6733dd2f9661b012` | 14365 → 14367 |
| `supabase/functions/telegram_bot/index.ts` | `c6fb47d58e36316a` | `5caf1bea9a668876` | 42981 → 42983 |

## 3. الحارس (Guard)

- **السجل (source of truth):** `architecture/governance/midad-endpoints.json` — المرجع المعياري، المراجع المتقاعدة، قوائم التخطي، ومسارات الإعفاء.
- **المشغّل:** `tools/architecture-governance/endpoint-registry-check.mjs`
  (`--root --registry --json --report`)، يخرج بغير الصفر فقط عند وجود `failures`.
- **الاختبارات:** `tests/midad-endpoint-registry.test.mjs` — 12 اختبارًا.
- **خط CI:** `.github/workflows/midad-endpoint-registry-guard.yml`
  (workflow_dispatch + pull_request على المسارات الحساسة + push على `main` و `fix/**` و `chore/**`؛ صلاحيات `contents: read` فقط).

**نموذج الشدّة المكوَّن من طبقتين:**

| الطبقة | المعنى |
| --- | --- |
| `exempt` | مسار معفى دائمًا (لا يفشل)، لحالات التاريخ المشروع والتأكيدات السلبية |
| `warning` | تحذير فقط: `docs/` و `research/` (اقتباسات تاريخية، لا مسار تشغيلي) |
| `failure` | مرجع متقاعد في مسار تشغيلي، مرجع غير مسجّل، أو خلل في سلامة السجل |

## 4. الأدلة (Evidence)

- مسح كامل للشجرة: `SCANNED_FILES=872` · `SKIPPED_FILES=1` · `RETIRED_REF_FAILURES=0`
  · `RETIRED_REF_WARNINGS=0` · `UNREGISTERED_REFS=0` · `INTEGRITY_FAILURES=0`
  → `ENDPOINT_REGISTRY_CHECK_OK` (exit 0).
- `node --test tests/midad-endpoint-registry.test.mjs` → 12/12 ✔.
- فحص التركيب للملفات المعدّلة (`node --check` لـ JS، `ast.parse` لـ Python، ورصد 0 مراجع متقاعدة
  متبقية خارج `.github/workflows/midad-fix-contract.yml:46`).
- حزمة الاختبارات كاملة: 838 → 850 اختبارًا، ومجموعة الفشل متطابقة تمامًا (0 انحدار من هذا التغيير).
- دليل DNS أعلاه.

## 5. المتابعات (Follow-ups)

- `.github/workflows/midad-fix-contract.yml:46` يحتفظ بالمرجع المتقاعد لأنه **تأكيد سلبي** مقصود
  (يفشل الخط إن عاد المرجع) — لذلك هو ضمن `retiredRefExemptPaths`.
- `docs/` و `research/` تُرجع `warning` فقط، وهذا سلوك مقصود.
- لا دفع إلى `main` ولا دمج في هذه الجولة؛ القرار النهائي لـ Ahwaz Ai.
