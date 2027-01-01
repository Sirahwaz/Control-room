const DEMO_MODE = true;
const CREDIT_DISABLED = true;
const translations = {
  en: {
    demo:"DEMO MODE · Synthetic preview data · No live card or funds",workspace:"YOUR FINANCIAL SPACE",overview:"Overview",cards:"My cards",activity:"Activity",security:"Security",settings:"Settings",creditTitle:"MIDAD Credit",creditCopy:"A future credit programme, subject to a licensed issuer partner.",coming:"COMING LATER",secureSpace:"Secure customer space",personalOverview:"PERSONAL FINANCE",welcome:"Your money, <span>in motion.</span>",welcomeSub:"A clearer view of your card and everyday spending.",previewAccount:"PREVIEW ACCOUNT",availableBalance:"AVAILABLE BALANCE",illustrative:"Illustrative value · not a real balance",yourCard:"YOUR MIDAD CARD",notIssued:"NOT ISSUED",previewOnly:"Visual preview only — no payment credentials",viewCard:"View card",insights:"AT A GLANCE",yourActivity:"Your activity",allActivity:"All activity",fundingNotice:"Your account is not funded or active. Live card services will appear only after verified funding and issuer approval.",cardManagement:"CARD MANAGEMENT",yourCards:"Your cards",cardsSub:"Manage your card programme and its status.",prepaidCard:"EUR PREPAID",virtualCardPreview:"Virtual card preview",cardNotIssuedCopy:"This is a product preview. No card has been issued and no card-network connection is active.",programme:"Programme",accountStatus:"Account status",pendingFunding:"Pending funding",issuer:"Issuer",notConnected:"Not connected",nextPhase:"NEXT PHASE",creditProgramme:"Credit programme",creditDetail:"Credit features require a verified, active programme from a licensed issuer. MIDAD will not create an internal credit book.",issuerRequired:"LICENSED PARTNER REQUIRED",transactions:"TRANSACTIONS",activityHistory:"Activity history",activitySub:"A sample of how card activity will be presented.",noLiveActivity:"No live transactions. These entries are synthetic interface examples.",protection:"PROTECTION",securityCentre:"Security centre",securitySub:"Security controls will be connected to trusted services before activation.",cardControls:"Card controls",cardControlsCopy:"Freeze, unfreeze and spending controls are unavailable until an issuer is connected.",strongAuth:"Strong authentication",strongAuthCopy:"Authentication and SCA will be configured with the selected issuer and identity provider.",pending:"PENDING",privacy:"Data protection",privacyCopy:"MIDAD's internal card domain is designed around provider tokens and opaque references — not raw card credentials.",designRule:"DESIGN RULE",preferences:"PREFERENCES",settingsSub:"Customer preferences for the MIDAD Card experience.",language:"Language",languageSub:"Choose your preferred interface language.",productStatus:"Product status",demoProduct:"Preview environment · no live services connected",sourceOfTruth:"Financial data source",sourceOfTruthSub:"midad-core · canonical card and ledger source",footerNote:"Independent customer app · Separate from MIDAD Control Room"
  },
  ar: {
    demo:"وضع تجريبي · بيانات اصطناعية · لا توجد بطاقة أو أموال حقيقية",workspace:"مساحتك المالية",overview:"نظرة عامة",cards:"بطاقاتي",activity:"النشاط",security:"الأمان",settings:"الإعدادات",creditTitle:"ائتمان MIDAD",creditCopy:"برنامج ائتماني مستقبلي يخضع لشراكة مع جهة إصدار مرخصة.",coming:"قريباً",secureSpace:"مساحة عملاء آمنة",personalOverview:"الشؤون المالية الشخصية",welcome:"أموالك، <span>بوضوح وتحكم.</span>",welcomeSub:"رؤية أوضح لبطاقتك ومصروفاتك اليومية.",previewAccount:"حساب تجريبي",availableBalance:"الرصيد المتاح",illustrative:"قيمة توضيحية وليست رصيداً حقيقياً",yourCard:"بطاقة MIDAD الخاصة بك",notIssued:"لم تصدر",previewOnly:"معاينة بصرية فقط — لا توجد بيانات دفع",viewCard:"عرض البطاقة",insights:"نظرة سريعة",yourActivity:"نشاطك",allActivity:"كل النشاط",fundingNotice:"حسابك غير ممول وغير نشط. لن تظهر الخدمات الحية إلا بعد التحقق من التمويل وموافقة جهة الإصدار.",cardManagement:"إدارة البطاقات",yourCards:"بطاقاتك",cardsSub:"إدارة برنامج البطاقة وحالتها.",prepaidCard:"مدفوعة مسبقاً EUR",virtualCardPreview:"معاينة بطاقة افتراضية",cardNotIssuedCopy:"هذه معاينة للمنتج. لم تصدر أي بطاقة ولا يوجد اتصال بشبكة بطاقات.",programme:"البرنامج",accountStatus:"حالة الحساب",pendingFunding:"بانتظار التمويل",issuer:"جهة الإصدار",notConnected:"غير متصلة",nextPhase:"المرحلة التالية",creditProgramme:"برنامج ائتماني",creditDetail:"تتطلب ميزات الائتمان برنامجاً موثقاً ونشطاً لدى جهة إصدار مرخصة. لن تنشئ MIDAD دفتر ائتمان داخلياً.",issuerRequired:"يتطلب شريكاً مرخصاً",transactions:"المعاملات",activityHistory:"سجل النشاط",activitySub:"مثال على طريقة عرض نشاط البطاقة.",noLiveActivity:"لا توجد معاملات حية. هذه البيانات اصطناعية لأغراض واجهة الاستخدام.",protection:"الحماية",securityCentre:"مركز الأمان",securitySub:"سيتم ربط ضوابط الأمان بالخدمات الموثوقة قبل التفعيل.",cardControls:"ضوابط البطاقة",cardControlsCopy:"التجميد وإلغاء التجميد وحدود الإنفاق غير متاحة قبل ربط جهة الإصدار.",strongAuth:"مصادقة قوية",strongAuthCopy:"ستتم تهيئة المصادقة وSCA بالتنسيق مع جهة الإصدار ومزود الهوية.",pending:"قيد الانتظار",privacy:"حماية البيانات",privacyCopy:"يعتمد نطاق البطاقات الداخلي على رموز المزود والمراجع غير المكشوفة، وليس بيانات البطاقة الخام.",designRule:"قاعدة تصميم",preferences:"التفضيلات",settingsSub:"تفضيلات العميل لتجربة MIDAD Card.",language:"اللغة",languageSub:"اختر لغة الواجهة المفضلة.",productStatus:"حالة المنتج",demoProduct:"بيئة معاينة · لا توجد خدمات حية متصلة",sourceOfTruth:"مصدر البيانات المالية",sourceOfTruthSub:"midad-core · المصدر المعتمد للبطاقات والدفتر المالي",footerNote:"تطبيق مستقل للعملاء · منفصل عن MIDAD Control Room"
  }
};
let currentLanguage = "en";
const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
function notify(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.add("show");
  window.clearTimeout(notify.timer);
  notify.timer = window.setTimeout(() => toast.classList.remove("show"), 2200);
}
function setLanguage(language) {
  currentLanguage = language;
  const dict = translations[language];
  document.documentElement.lang = language;
  document.documentElement.dir = language === "ar" ? "rtl" : "ltr";
  $$("[data-i18n]").forEach((node) => {
    const value = dict[node.dataset.i18n];
    if (value) node.innerHTML = value;
  });
  $("#language-toggle").textContent = language === "en" ? "عربي" : "English";
  $("#current-section").textContent = dict[$(".nav-item.active")?.dataset.view] || dict.overview;
}
function showView(name) {
  $$(".view").forEach((view) => view.classList.toggle("active-view", view.id === "view-" + name));
  $$(".nav-item[data-view]").forEach((button) => button.classList.toggle("active", button.dataset.view === name));
  const dict = translations[currentLanguage];
  $("#current-section").textContent = dict[name] || dict.overview;
  window.scrollTo({ top: 0, behavior: "smooth" });
}
$$(".nav-item[data-view]").forEach((button) => button.addEventListener("click", () => showView(button.dataset.view)));
$$("[data-go]").forEach((button) => button.addEventListener("click", () => showView(button.dataset.go)));
$("#language-toggle").addEventListener("click", () => setLanguage(currentLanguage === "en" ? "ar" : "en"));
$("#language-toggle-secondary").addEventListener("click", () => setLanguage(currentLanguage === "en" ? "ar" : "en"));
let balanceVisible = true;
$("#balance-toggle").addEventListener("click", () => {
  balanceVisible = !balanceVisible;
  $("#balance-value").textContent = balanceVisible ? "2,450.80" : "••••••";
  $("#balance-toggle").setAttribute("aria-label", balanceVisible ? "Hide balance" : "Show balance");
});
if (!DEMO_MODE || !CREDIT_DISABLED) {
  throw new Error("The standalone preview must remain demo-only and credit-disabled until its trusted integration gate is implemented.");
}
