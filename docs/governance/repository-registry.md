# MIDAD — سجل المستودعات (طبقتا الحوكمة)

## النموذج الحالي: طبقتان

| الطبقة | الملف | الملكية | التغطية | الطبيعة |
| --- | --- | --- | --- | --- |
| 1. خريطة التدقيق المنسّقة | `architecture/governance/manifest.json` | بشرية | 7 مستودعات | مثبّتة على `auditDate 2026-11-08` و `auditBaselineCommit aa7650869bdd7f9ae6fd77d6b30488e83ace0046` |
| 2. سجل المستودعات المولَّد | `architecture/governance/repository-registry.json` | آلية (قابلة للتحديث) | **12 مستودعًا** | مشتقّ من القائمة الحيّة لحساب المالك |

الطبقة الثانية أُضيفت لأن **خمسة مستودعات حيّة لم تكن مذكورة في أي سجل حوكمة داخل المستودع**
(عدد مرّات الذكر = 0 في الخريطة وفي كل ملفات المستودع):

- `Sirahwaz/midad-appforge`
- `Sirahwaz/midad-data-lab`
- `Sirahwaz/midad-bin-intelligence`
- `Sirahwaz/midad-bin-checker`
- `Sirahwaz/-midad-token-launch-radar`

## ما لا تفعله هذه الطبقة

لا تُعدِّل الخريطة المنسّقة ولا تُغيّر `auditDate` ولا `auditBaselineCommit`. الخريطة المنسّقة
وثيقة تدقيق مملوكة للإنسان، وتوسيعها قرار مالك. لذا يُنتج السجل ملف اقتراح مستقلًا:

`architecture/governance/curated-manifest-proposal.json` — خمسة قيود جاهزة بنفس شكل قيود الخريطة
المنسّقة (نفس ترتيب الحقول)، وحالتها `proposal_only_owner_ratification_required`، والأدوار فيها
**مقترحة لا مُصادَق عليها**، مع تسجيل اللغة والحجم و`pushed_at` لكل مستودع كدليل.

## الأدوار المقترحة (بانتظار مصادقة المالك)

| المستودع | الدور المقترح | الحالة المقترحة |
| --- | --- | --- |
| `midad-appforge` | `application_factory` | active |
| `midad-data-lab` | `data_engineering_lab` | active |
| `midad-bin-intelligence` | `file_intelligence_analysis` | active |
| `midad-bin-checker` | `file_intelligence_malware_check` | active |
| `-midad-token-launch-radar` | `token_launch_monitoring` | active |

ملاحظة: مخطط الحوكمة يُغلق `visibility` و`status` فقط، أما `role` فحقل حر، لذلك لا يحتاج أي
دور مقترح إلى توسيع المخطط.

## التحديث والتحقق

```bash
# تحديث السجل من القائمة الحيّة (يتطلب gh مصادقًا)
node tools/architecture-governance/repository-registry-sync.mjs --write

# كشف الانحراف بلا كتابة (exit 1 عند الانحراف)
node tools/architecture-governance/repository-registry-sync.mjs

# حارس CI: اختبارات السجل + تحقّق الخريطة المنسّقة (بلا شبكة)
node --test tests/repository-registry.test.mjs
node tools/architecture-governance/cli.mjs --manifest architecture/governance/manifest.json
```

خط CI `.github/workflows/midad-governance-registry-check.yml` يشغّل الحارس عبر `workflow_dispatch`
وعند تغييرات الحوكمة/الأدوات، بصلاحية `contents: read` فقط.
