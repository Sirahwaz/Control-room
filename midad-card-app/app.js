const DEMO_MODE = true;
const CREDIT_DISABLED = true;
const translations = {
  en: {
    demo:"DEMO MODE · Synthetic preview data · No live card or funds",workspace:"YOUR FINANCIAL SPACE",overview:"Overview",cards:"My cards",activity:"Activity",security:"Security",settings:"Settings",creditTitle:"MIDAD Credit",creditCopy:"A future credit programme, subject to a licensed issuer partner.",coming:"COMING LATER",secureSpace:"Secure customer space",personalOverview:"PERSONAL FINANCE",welcome:"Your money, <span>in motion.</span>",welcomeSub:"A clearer view of your card and everyday spending.",previewAccount:"PREVIEW ACCOUNT",availableBalance:"AVAILABLE BALANCE",illustrative:"Illustrative value · not a real balance",yourCard:"YOUR MIDAD CARD",notIssued:"NOT ISSUED",previewOnly:"Visual preview only — no payment credentials",viewCard:"View card",insights:"AT A GLANCE",yourActivity:"Your activity",allActivity:"All activity",fundingNotice:"Your account is not funded or active. Live card services will appear only after verified funding and issuer approval.",cardManagement:"CARD MANAGEMENT",yourCards:"Your cards",cardsSub:"Manage your card programme and its status.",prepaidCard:"EUR PREPAID",virtualCardPreview:"Virtual card preview",cardNotIssuedCopy:"This is a product preview. No card has been issued and no card-network connection is active.",programme:"Programme",accountStatus:"Account status",pendingFunding:"Pending funding",issuer:"Issuer",notConnected:"Not connected",nextPhase:"NEXT PHASE",creditProgramme:"Credit programme",creditDetail:"Credit features require a verified, active programme from a licensed issuer. MIDAD will not create an internal credit book.",issuerRequired:"LICENSED PARTNER REQUIRED",transactions:"TRANSACTIONS",activityHistory:"Activity history",activitySub:"A sample of how card activity will be presented.",noLiveActivity:"No live transactions. These entries are synthetic interface examples.",protection:"PROTECTION",securityCentre:"Security centre",securitySub:"Security controls will be connected to trusted services before activation.",cardControls:"Card controls",cardControlsCopy:"Freeze, unfreeze and spending controls are unavailable until an issuer is connected.",strongAuth:"Strong authentication",strongAuthCopy:"Authentication and SCA will be configured with the selected issuer and identity provider.",pending:"PENDING",privacy:"Data protection",privacyCopy:"MIDAD's internal card domain is designed around provider tokens and opaque references — not raw card credentials.",designRule:"DESIGN RULE",preferences:"PREFERENCES",settingsSub:"Customer preferences for the MIDAD Card experience.",language:"Language",languageSub:"Choose your preferred interface language.",productStatus:"Product status",demoProduct:"Preview environment · no live services connected",sourceOfTruth:"Financial data source",sourceOfTruthSub:"midad-core · canonical card and ledger source",footerNote:"Independent customer app · Separate from MIDAD Control Room",customerAccess:"CUSTOMER ACCESS",authTitle:"Sign in to your card space",authCopy:"Use your MIDAD account to view your own card and ledger data. No account creation or card activation is offered here.",emailLabel:"Email address",passwordLabel:"Password",signIn:"Sign in securely",demoPreview:"Continue with demo preview",authFootnote:"The customer API is read-only. Card issuance, funding and payment controls remain unavailable."
  },
  ar: {
    demo:"وضع تجريبي · بيانات اصطناعية · لا توجد بطاقة أو أموال حقيقية",workspace:"مساحتك المالية",overview:"نظرة عامة",cards:"بطاقاتي",activity:"النشاط",security:"الأمان",settings:"الإعدادات",creditTitle:"ائتمان MIDAD",creditCopy:"برنامج ائتماني مستقبلي يخضع لشراكة مع جهة إصدار مرخصة.",coming:"قريباً",secureSpace:"مساحة عملاء آمنة",personalOverview:"الشؤون المالية الشخصية",welcome:"أموالك، <span>بوضوح وتحكم.</span>",welcomeSub:"رؤية أوضح لبطاقتك ومصروفاتك اليومية.",previewAccount:"حساب تجريبي",availableBalance:"الرصيد المتاح",illustrative:"قيمة توضيحية وليست رصيداً حقيقياً",yourCard:"بطاقة MIDAD الخاصة بك",notIssued:"لم تصدر",previewOnly:"معاينة بصرية فقط — لا توجد بيانات دفع",viewCard:"عرض البطاقة",insights:"نظرة سريعة",yourActivity:"نشاطك",allActivity:"كل النشاط",fundingNotice:"حسابك غير ممول وغير نشط. لن تظهر الخدمات الحية إلا بعد التحقق من التمويل وموافقة جهة الإصدار.",cardManagement:"إدارة البطاقات",yourCards:"بطاقاتك",cardsSub:"إدارة برنامج البطاقة وحالتها.",prepaidCard:"مدفوعة مسبقاً EUR",virtualCardPreview:"معاينة بطاقة افتراضية",cardNotIssuedCopy:"هذه معاينة للمنتج. لم تصدر أي بطاقة ولا يوجد اتصال بشبكة بطاقات.",programme:"البرنامج",accountStatus:"حالة الحساب",pendingFunding:"بانتظار التمويل",issuer:"جهة الإصدار",notConnected:"غير متصلة",nextPhase:"المرحلة التالية",creditProgramme:"برنامج ائتماني",creditDetail:"تتطلب ميزات الائتمان برنامجاً موثقاً ونشطاً لدى جهة إصدار مرخصة. لن تنشئ MIDAD دفتر ائتمان داخلياً.",issuerRequired:"يتطلب شريكاً مرخصاً",transactions:"المعاملات",activityHistory:"سجل النشاط",activitySub:"مثال على طريقة عرض نشاط البطاقة.",noLiveActivity:"لا توجد معاملات حية. هذه البيانات اصطناعية لأغراض واجهة الاستخدام.",protection:"الحماية",securityCentre:"مركز الأمان",securitySub:"سيتم ربط ضوابط الأمان بالخدمات الموثوقة قبل التفعيل.",cardControls:"ضوابط البطاقة",cardControlsCopy:"التجميد وإلغاء التجميد وحدود الإنفاق غير متاحة قبل ربط جهة الإصدار.",strongAuth:"مصادقة قوية",strongAuthCopy:"ستتم تهيئة المصادقة وSCA بالتنسيق مع جهة الإصدار ومزود الهوية.",pending:"قيد الانتظار",privacy:"حماية البيانات",privacyCopy:"يعتمد نطاق البطاقات الداخلي على رموز المزود والمراجع غير المكشوفة، وليس بيانات البطاقة الخام.",designRule:"قاعدة تصميم",preferences:"التفضيلات",settingsSub:"تفضيلات العميل لتجربة MIDAD Card.",language:"اللغة",languageSub:"اختر لغة الواجهة المفضلة.",productStatus:"حالة المنتج",demoProduct:"بيئة معاينة · لا توجد خدمات حية متصلة",sourceOfTruth:"مصدر البيانات المالية",sourceOfTruthSub:"midad-core · المصدر المعتمد للبطاقات والدفتر المالي",footerNote:"تطبيق مستقل للعملاء · منفصل عن MIDAD Control Room",customerAccess:"دخول العملاء",authTitle:"سجّل الدخول إلى مساحة بطاقتك",authCopy:"استخدم حساب MIDAD لعرض بيانات بطاقتك ودفترك المالي. لا يتوفر إنشاء حساب أو تفعيل بطاقة من هذه الواجهة.",emailLabel:"البريد الإلكتروني",passwordLabel:"كلمة المرور",signIn:"تسجيل الدخول الآمن",demoPreview:"المتابعة بالمعاينة التجريبية",authFootnote:"واجهة API للقراءة فقط. إصدار البطاقة والتمويل والمدفوعات غير متاحة."
  }
};
let currentLanguage = "en";
let balanceVisible = true;
let balanceDisplayText = "2,450.80";
let customerSession = null;
let customerMode = false;
let customerDataUnavailable = false;
let currentCustomerSnapshot = null;
let lastLoadedAccessToken = "";
const DEMO_ACTIVITY = [
  { id: "demo-auth-1", card_id: "demo-card", amount_minor: "4260", currency: "EUR", decision: "DECLINE", status: "DEMO · DECLINED", merchant_ref: "Green Market", merchant_category_code: "Groceries", reason_code: "DEMO", occurred_at: "2026-12-29T12:00:00Z" },
  { id: "demo-auth-2", card_id: "demo-card", amount_minor: "1820", currency: "EUR", decision: "DECLINE", status: "DEMO · REVERSED", merchant_ref: "City Transport", merchant_category_code: "Transport", reason_code: "DEMO", occurred_at: "2026-12-27T09:30:00Z" },
  { id: "demo-auth-3", card_id: "demo-card", amount_minor: "640", currency: "EUR", decision: "DECLINE", status: "DEMO · DECLINED", merchant_ref: "Corner Coffee", merchant_category_code: "Food & drink", reason_code: "DEMO", occurred_at: "2026-12-24T08:15:00Z" },
];
const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const config = window.MIDAD_CARD_CONFIG || {};
const supabaseClient = window.supabase && config.supabaseUrl && config.publishableKey
  ? window.supabase.createClient(config.supabaseUrl, config.publishableKey, {
      auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true },
    })
  : null;

function notify(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.add("show");
  window.clearTimeout(notify.timer);
  notify.timer = window.setTimeout(() => toast.classList.remove("show"), 2200);
}
function setAuthMessage(message, isError = false) {
  const node = $("#auth-message");
  node.textContent = message;
  node.classList.toggle("error", isError);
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
  if (customerMode && currentCustomerSnapshot) {
    renderCustomerSnapshot(currentCustomerSnapshot);
  } else if (customerMode && customerDataUnavailable) {
    renderUnavailableState();
  } else {
    $("#demo-strip").textContent = language === "ar" ? "وضع تجريبي · بيانات اصطناعية · لا توجد بطاقة أو أموال حقيقية" : "DEMO MODE · Synthetic preview data · No live card or funds";
  }
}
function showView(name) {
  $$(".view").forEach((view) => view.classList.toggle("active-view", view.id === "view-" + name));
  $$(".nav-item[data-view]").forEach((button) => button.classList.toggle("active", button.dataset.view === name));
  const dict = translations[currentLanguage];
  $("#current-section").textContent = dict[name] || dict.overview;
  window.scrollTo({ top: 0, behavior: "smooth" });
}
function showAuthOverlay() {
  $("#auth-overlay").classList.remove("hidden");
  $("#session-button").textContent = "S";
  $("#session-button").title = "Sign in";
  $("#demo-strip").textContent = currentLanguage === "ar" ? "وضع تجريبي · بيانات اصطناعية · لا توجد بطاقة أو أموال حقيقية" : "DEMO MODE · Synthetic preview data · No live card or funds";
}
function hideAuthOverlay() {
  $("#auth-overlay").classList.add("hidden");
}
function formatMinorUnits(value, currency = "EUR") {
  let amount;
  try { amount = BigInt(value); } catch { return "—"; }
  const negative = amount < 0n;
  const absolute = negative ? -amount : amount;
  const whole = absolute / 100n;
  const fraction = (absolute % 100n).toString().padStart(2, "0");
  const locale = currentLanguage === "ar" ? "ar" : "en";
  const formattedWhole = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(whole);
  const symbol = currency === "EUR" ? "€" : currency + " ";
  return (negative ? "−" : "") + symbol + formattedWhole + "." + fraction;
}
function renderActivityList(target, items) {
  target.replaceChildren();
  if (!items.length) {
    const empty = document.createElement("div");
    empty.className = "empty-note";
    empty.textContent = currentLanguage === "ar" ? "لا توجد معاملات مرتبطة بهذا الحساب بعد." : "No card activity is available for this account yet.";
    target.appendChild(empty);
    return;
  }
  for (const item of items) {
    const row = document.createElement("div");
    row.className = "activity-row";
    const icon = document.createElement("div");
    icon.className = "merchant-icon";
    icon.textContent = (item.merchant_ref || "M").trim().slice(0, 1).toUpperCase() || "M";
    const info = document.createElement("div");
    info.className = "merchant-info";
    const merchant = document.createElement("strong");
    merchant.textContent = item.merchant_ref || "Card transaction";
    const detail = document.createElement("span");
    const when = new Date(item.occurred_at);
    const dateText = Number.isNaN(when.getTime()) ? item.occurred_at : when.toLocaleString(currentLanguage);
    detail.textContent = (item.merchant_category_code || "Card payment") + " · " + dateText;
    info.append(merchant, detail);
    const meta = document.createElement("div");
    meta.className = "activity-meta";
    const amount = document.createElement("strong");
    amount.textContent = formatMinorUnits(item.amount_minor, item.currency);
    const state = document.createElement("span");
    state.className = "transaction-state";
    state.textContent = item.status || item.decision || "RECORDED";
    meta.append(amount, state);
    row.append(icon, info, meta);
    target.appendChild(row);
  }
}
function updateCardPresentation(account) {
  const cards = account?.cards || [];
  const hasCard = cards.length > 0;
  $$(".virtual-card").forEach((card) => {
    card.classList.toggle("hidden", !hasCard);
    if (hasCard) {
      const item = cards[0];
      card.querySelector(".vc-number").textContent = "••••  ••••  ••••  ••••";
      card.querySelector(".vc-holder").textContent = "MIDAD CARD";
      card.querySelector(".vc-type").textContent = (item.status || "CARD") + " · " + (account?.currency || "EUR");
    }
  });
  $("#no-card-overview").classList.toggle("visible", !hasCard);
  $("#no-card-detail").classList.toggle("visible", !hasCard);
  const noCardText = currentLanguage === "ar" ? "لم تصدر بطاقة لهذا الحساب." : "No card has been issued to this account.";
  $("#no-card-overview").textContent = noCardText;
  $("#no-card-detail").textContent = noCardText;
  $("#card-description").textContent = hasCard
    ? (currentLanguage === "ar" ? "بيانات البطاقة الحساسة لا تُعرض في هذه الواجهة." : "Sensitive card credentials are never displayed in this interface.")
    : noCardText;
  $("#card-preview-note").textContent = hasCard
    ? (currentLanguage === "ar" ? "بيانات البطاقة محمية ولا تظهر هنا." : "Card credentials are protected and are not displayed here.")
    : noCardText;
  const status = hasCard ? cards[0].status.replaceAll("_", " ") : (currentLanguage === "ar" ? "لم تصدر" : "NOT ISSUED");
  $("#card-status-overview").textContent = status;
  $("#card-status-detail").textContent = status;
  $("#card-status-detail").classList.toggle("good", hasCard && cards[0].status === "ACTIVE");
}
function renderCustomerSnapshot(snapshot) {
  currentCustomerSnapshot = snapshot;
  customerDataUnavailable = false;
  const account = snapshot.accounts[0] || null;
  customerMode = true;
  balanceDisplayText = account ? formatMinorUnits(account.available_balance_minor, account.currency) : "—";
  $("#balance-value").textContent = balanceVisible ? balanceDisplayText : "••••••";
  $("#balance-note").textContent = currentLanguage === "ar" ? "قراءة مباشرة من midad-core" : "Live read-only data from midad-core";
  $("#balance-mode").textContent = "LIVE · READ ONLY";
  $("#account-mode").textContent = currentLanguage === "ar" ? "بيانات حساب مباشرة" : "LIVE CUSTOMER DATA";
  $("#account-status").textContent = account ? account.status.replaceAll("_", " ") : (currentLanguage === "ar" ? "لا يوجد حساب" : "NO ACCOUNT");
  $("#balance-period").textContent = account ? account.currency + " · " + account.funding_model : "EUR · PREPAID";
  $("#funding-notice-text").textContent = !account
    ? (currentLanguage === "ar" ? "لا يوجد حساب مسبق الدفع مرتبط بهذا المستخدم." : "No prepaid account is linked to this customer yet.")
    : account.status !== "ACTIVE"
      ? (currentLanguage === "ar" ? "الحساب غير نشط بعد؛ الخدمات الحية تنتظر استكمال التمويل والتحقق." : "This account is not active yet; live card services remain gated on verified funding.")
      : (currentLanguage === "ar" ? "الحساب نشط. إصدار البطاقة والوصول إلى الشبكة يتطلبان موافقة جهة الإصدار." : "The account is active. Card issuance and network access still require issuer approval.");
  $("#activity-subtitle").textContent = currentLanguage === "ar" ? "تفويضات البطاقة من midad-core · أحدث السجلات" : "Card authorizations from midad-core · latest records";
  $("#product-status-description").textContent = currentLanguage === "ar" ? "جلسة عميل موثقة · بيانات للقراءة فقط" : "Authenticated customer session · read-only data";
  updateCardPresentation(account);
  renderActivityList($("#overview-activity-list"), snapshot.activity);
  renderActivityList($("#activity-history-list"), snapshot.activity);
  $("#demo-strip").textContent = currentLanguage === "ar"
    ? "جلسة موثقة · بيانات حقيقية للقراءة فقط"
    : "AUTHENTICATED SESSION · LIVE READ-ONLY DATA";
  $("#session-button").textContent = "↪";
  $("#session-button").title = currentLanguage === "ar" ? "تسجيل الخروج" : "Sign out";
  $("#session-button").setAttribute("aria-label", currentLanguage === "ar" ? "تسجيل الخروج" : "Sign out");
}
function renderUnavailableState() {
  currentCustomerSnapshot = null;
  customerDataUnavailable = true;
  customerMode = true;
  balanceDisplayText = "—";
  $("#balance-value").textContent = "—";
  $("#balance-note").textContent = currentLanguage === "ar" ? "تعذر تحميل بيانات الحساب" : "Customer data could not be loaded";
  $("#balance-mode").textContent = "UNAVAILABLE";
  $("#demo-strip").textContent = currentLanguage === "ar" ? "جلسة موثقة · بيانات الحساب غير متاحة" : "AUTHENTICATED SESSION · CUSTOMER DATA UNAVAILABLE";
  $("#product-status-description").textContent = currentLanguage === "ar" ? "تعذر تحميل بيانات الجلسة" : "Authenticated session · customer data unavailable";
  $("#account-mode").textContent = currentLanguage === "ar" ? "البيانات غير متاحة" : "DATA UNAVAILABLE";
  $("#account-status").textContent = currentLanguage === "ar" ? "تعذر التحميل" : "LOAD FAILED";
  $("#funding-notice-text").textContent = currentLanguage === "ar" ? "تعذر الوصول إلى بيانات البطاقة. لم نعرض بيانات تجريبية بدلاً منها." : "Customer data is unavailable. Demo values are not substituted into an authenticated session.";
  updateCardPresentation(null);
  renderActivityList($("#overview-activity-list"), []);
  renderActivityList($("#activity-history-list"), []);
}
async function loadCustomerSnapshot(session) {
  if (!session?.access_token || !config.customerApiUrl || !config.publishableKey) return;
  if (lastLoadedAccessToken === session.access_token) return;
  lastLoadedAccessToken = session.access_token;
  try {
    const response = await fetch(config.customerApiUrl + "?limit=20", {
      method: "GET",
      headers: { apikey: config.publishableKey, Authorization: "Bearer " + session.access_token },
      cache: "no-store",
    });
    if (response.status === 401) {
      await supabaseClient.auth.signOut();
      setAuthMessage(currentLanguage === "ar" ? "انتهت صلاحية الجلسة. سجل الدخول مجدداً." : "Your session is invalid or expired. Please sign in again.", true);
      return;
    }
    if (!response.ok) throw new Error("customer_api_unavailable");
    const payload = await response.json();
    if (!payload?.ok || !Array.isArray(payload.accounts) || !Array.isArray(payload.activity)) throw new Error("customer_api_invalid_response");
    renderCustomerSnapshot(payload);
  } catch {
    renderUnavailableState();
    notify(currentLanguage === "ar" ? "تعذر تحميل بيانات البطاقة من midad-core." : "Could not load card data from midad-core.");
  }
}
async function activateCustomerSession(session) {
  if (!session?.access_token) return;
  customerSession = session;
  hideAuthOverlay();
  $("#session-button").textContent = "↪";
  $("#session-button").title = "Sign out";
  await loadCustomerSnapshot(session);
}
function activateDemoMode() {
  currentCustomerSnapshot = null;
  customerDataUnavailable = false;
  customerMode = false;
  customerSession = null;
  lastLoadedAccessToken = "";
  $("#signin-password").value = "";
  hideAuthOverlay();
  $("#demo-strip").textContent = currentLanguage === "ar" ? "وضع تجريبي · بيانات اصطناعية · لا توجد بطاقة أو أموال حقيقية" : "DEMO MODE · Synthetic preview data · No live card or funds";
  $("#balance-mode").textContent = "DEMO";
  $("#account-mode").textContent = currentLanguage === "ar" ? "حساب تجريبي" : "PREVIEW ACCOUNT";
  $("#balance-note").textContent = translations[currentLanguage].illustrative;
  balanceDisplayText = "2,450.80";
  $("#balance-value").textContent = balanceVisible ? balanceDisplayText : "••••••";
  $("#account-status").textContent = translations[currentLanguage].pendingFunding;
  $("#balance-period").textContent = "EUR · PREPAID";
  $("#funding-notice-text").textContent = translations[currentLanguage].fundingNotice;
  $("#card-description").textContent = translations[currentLanguage].cardNotIssuedCopy;
  $("#card-preview-note").textContent = translations[currentLanguage].previewOnly;
  $("#activity-subtitle").textContent = translations[currentLanguage].activitySub;
  $("#product-status-description").textContent = translations[currentLanguage].demoProduct;
  $("#card-status-overview").textContent = currentLanguage === "ar" ? "لم تصدر" : "NOT ISSUED";
  $("#card-status-detail").textContent = currentLanguage === "ar" ? "لم تصدر" : "NOT ISSUED";
  $("#card-status-detail").classList.remove("good");
  $$(".virtual-card").forEach((card) => {
    card.classList.remove("hidden");
    card.querySelector(".vc-number").textContent = "••••  ••••  ••••  4821";
    card.querySelector(".vc-holder").textContent = "SAM DEMO";
    card.querySelector(".vc-type").textContent = "VIRTUAL · EUR";
  });
  renderActivityList($("#overview-activity-list"), DEMO_ACTIVITY);
  renderActivityList($("#activity-history-list"), DEMO_ACTIVITY);
  $("#no-card-overview").classList.remove("visible");
  $("#no-card-detail").classList.remove("visible");
  $("#session-button").textContent = "S";
  $("#session-button").title = currentLanguage === "ar" ? "تسجيل الدخول" : "Sign in";
  $("#session-button").setAttribute("aria-label", currentLanguage === "ar" ? "تسجيل الدخول" : "Sign in");
}
function setAuthBusy(busy) {
  $("#signin-submit").disabled = busy;
  $("#signin-submit").textContent = busy ? (currentLanguage === "ar" ? "جارٍ التحقق..." : "Checking session…") : translations[currentLanguage].signIn;
}
function initialiseAuthentication() {
  $("#signin-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!supabaseClient) {
      setAuthMessage("Authentication client is unavailable. Use the demo preview for now.", true);
      return;
    }
    const email = $("#signin-email").value.trim();
    const password = $("#signin-password").value;
    setAuthBusy(true);
    setAuthMessage("");
    const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
    $("#signin-password").value = "";
    setAuthBusy(false);
    if (error || !data?.session) {
      setAuthMessage(currentLanguage === "ar" ? "تعذر تسجيل الدخول. تحقق من البريد وكلمة المرور." : "Sign-in failed. Check your email and password.", true);
      return;
    }
    await activateCustomerSession(data.session);
    setAuthMessage("");
  });
  $("#demo-mode-button").addEventListener("click", activateDemoMode);
  $("#session-button").addEventListener("click", async () => {
    if (customerSession && supabaseClient) {
      const { error } = await supabaseClient.auth.signOut();
      if (error) notify("Sign out could not be completed.");
      return;
    }
    $("#auth-overlay").classList.remove("hidden");
  });
  if (!supabaseClient) {
    setAuthMessage("Secure sign-in is unavailable. Demo preview remains available.", true);
    return;
  }
  supabaseClient.auth.onAuthStateChange((event, session) => {
    if (session) {
      window.setTimeout(() => { void activateCustomerSession(session); }, 0);
    } else if (event === "SIGNED_OUT") {
      customerSession = null;
      lastLoadedAccessToken = "";
      activateDemoMode();
      $("#auth-overlay").classList.remove("hidden");
    }
  });
  supabaseClient.auth.getSession().then(({ data, error }) => {
    if (error) {
      showAuthOverlay();
      setAuthMessage("Could not restore your sign-in session. Please sign in again.", true);
      return;
    }
    if (data.session) void activateCustomerSession(data.session);
    else showAuthOverlay();
  });
}

$$(".nav-item[data-view]").forEach((button) => button.addEventListener("click", () => showView(button.dataset.view)));
$$("[data-go]").forEach((button) => button.addEventListener("click", () => showView(button.dataset.go)));
$("#language-toggle").addEventListener("click", () => setLanguage(currentLanguage === "en" ? "ar" : "en"));
$("#language-toggle-secondary").addEventListener("click", () => setLanguage(currentLanguage === "en" ? "ar" : "en"));
$("#balance-toggle").addEventListener("click", () => {
  balanceVisible = !balanceVisible;
  $("#balance-value").textContent = balanceVisible ? balanceDisplayText : "••••••";
  $("#balance-toggle").setAttribute("aria-label", balanceVisible ? "Hide balance" : "Show balance");
});
initialiseAuthentication();

if (!DEMO_MODE || !CREDIT_DISABLED) {
  throw new Error("The customer app must keep demo fallback and credit disabled until licensed programme gates are met.");
}
