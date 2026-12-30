(() => {
  "use strict";
  const STORAGE_KEY = "midad-browser-mesh-settings-v1";
  const defaults = {
    theme: "dark",
    accent: "cyan",
    fontScale: 100,
    language: "ar",
    headline: "متصفح مداد Mesh",
    subtitle: "متصفح محلي متصل بمعمارية تشغيل موزعة — دون اشتراط خادم VPS دائم."
  };
  const translations = {
    ar: {
      localReady:"المحرك المحلي جاهز", cloudPending:"الخدمات السحابية بانتظار التفعيل",
      navMesh:"الشبكة والتشغيل", navNetwork:"Proxy & Network", navVault:"الخزنة الآمنة", navExtensions:"متصفحات وإضافات", navAppearance:"المظهر والتخصيص",
      runtimeTitle:"خريطة التشغيل الموزّع", runtimeDescription:"كل منصة تؤدي دوراً محدداً؛ ولا نفترض جاهزية أي عقدة قبل وصول دليل تشغيل حي.",
      androidDescription:"محرك WebView مدمج، صفحة رئيسية محفوظة داخل APK، وتصفح مباشر من شريط العنوان الأصلي.",
      cloudDescription:"Durable Objects + Queues لإدارة المهام والـ leases والـ checkpoints والإشارات.",
      githubDescription:"عمال Linux مؤقتون لمهام CPU_BATCH المحددة؛ لا تُشغّل جلسات المتصفح المستمرة هنا.",
      browserRunDescription:"جلسات متصفح سحابية تفاعلية قصيرة العمر مع Live View مباشر، منفصلة عن عمال CPU.",
      topologyTitle:"تدفق العمل بين المنصات", topologyLocal:"تصفح بشري · Offline Home · واجهة التحكم",
      noVpsTitle:"لا يتطلب VPS دائم", noVpsDescription:"يمكن تشغيل المعمارية عبر Control Plane serverless وعمال مؤقتين وجهاز Android المحلي. يبقى VPS أو Linux node خياراً تخصصياً فقط، وليس شرطاً أساسياً.",
      deviceStateTitle:"حالة الجهاز", appBundle:"حزمة التطبيق المحلية", internetState:"اتصال الإنترنت", cloudHealth:"فحص Cloudflare Health", browserWorker:"Browser Worker Heartbeat",
      honestyNote:"فحص Cloudflare Health وHeartbeat وعمال CPU مستقل عن Browser Run. تُعرض حالة Browser Run بعد مصادقة مالك MIDAD واتصال Worker مباشرة.",
      networkTitle:"التحكم بالاتصال وProxy", networkDescription:"سياسات واضحة لكل نطاق تشغيل، مع منع التحويل الصامت إلى Direct عند فشل المسار.",
      proxyStatus:"لا توجد مسارات Proxy فعّالة", proxyStatusDescription:"مصادر السياسة موجودة في المستودع؛ لم يتم ربط API حي أو تفعيل مزوّد.",
      proxyNoSecrets:"بيانات اعتماد Proxy لا تدخل APK ولا Local Storage. تُحلّ عبر Vault lease من جهة الخادم فقط.",
      scopeTitle:"نطاقات التوجيه", vaultTitle:"الخزنة المركزية الآمنة",
      vaultDescription:"تخزين مشفر ومراجع أسرار قصيرة العمر، دون إظهار قيمة أي مفتاح في واجهة المستخدم.",
      vaultBrokerTitle:"Vault Broker", vaultBrokerDescription:"الكود المركزي يدعم التشفير، ربط المالك والنطاق والغرض، leases محددة المدة، الإبطال والتدقيق. يحتاج نشر Worker ومفاتيح بيئة آمنة قبل التشغيل الحقيقي.",
      securityBoundary:"حد أمان أساسي", securityBoundaryDescription:"لا تُدخل كلمات مرور أو API keys هنا. الـ APK لا يحمل Cloudflare Admin Key أو GitHub App Private Key أو أسرار Proxy.",
      extensionsTitle:"المتصفحات والإضافات", extensionsDescription:"ربط Chrome وEdge وFirefox عبر Companion Extensions مع محرك صلاحيات موحد.",
      chromeExtensionDescription:"حزمة Chromium Manifest V3 لاستخراج البيانات محلياً.", edgeExtensionDescription:"حزمة متوافقة مع Chromium مع تحقق خاص بـ Edge.", firefoxExtensionDescription:"حزمة WebExtensions لمحرك Gecko وتوافق خلفية Firefox.",
      extractionSourcesTitle:"مصادر الاستخراج", extractionSourcesDescription:"Active Tab · Tabs · Bookmarks · History · Downloads. تُحفظ النتائج محلياً وتُصدّر عند طلب المستخدم.",
      permissionBoundaryTitle:"صلاحيات الوصول", permissionBoundaryDescription:"صلاحيات tabs/history/bookmarks/downloads والوصول للمواقع تُطلب اختيارياً عند الحاجة. لا استخراج لكلمات المرور أو Cookies أو رموز الجلسات.",
      extensionAndroidNote:"إضافات سطح المكتب منفصلة عن Android WebView؛ يستخدم Android طبقة Plugin Fabric أصلية واستيراداً آمناً.",
      appearanceTitle:"المظهر وتخصيص الواجهة", appearanceDescription:"عدّل الإضاءة والألوان وحجم الخط واللغة والنصوص؛ تُحفظ التفضيلات على الجهاز دون حساب سحابي.",
      themeLabel:"نمط الإضاءة", accentLabel:"لون الواجهة", fontLabel:"حجم الخط", languageLabel:"لغة الواجهة",
      textEditorTitle:"تعديل نصوص الصفحة الرئيسية", headlineLabel:"العنوان الرئيسي", subtitleLabel:"الوصف",
      previewLabel:"معاينة مباشرة", saveButton:"حفظ التغييرات", resetButton:"استعادة الافتراضي",
      footerTrust:"واجهة Offline-first · لا أسرار داخل التطبيق · لا ادعاء تشغيل حي",
      saved:"تم حفظ تفضيلات الواجهة على هذا الجهاز.", reset:"تمت استعادة الإعدادات الافتراضية."
    },
    en: {
      localReady:"Local engine ready", cloudPending:"Cloud services pending activation",
      navMesh:"Runtime Mesh", navNetwork:"Proxy & Network", navVault:"Secure Vault", navExtensions:"Browsers & Plugins", navAppearance:"Appearance",
      runtimeTitle:"Distributed runtime topology", runtimeDescription:"Each platform has a defined role. A node is not marked ready without live operational evidence.",
      androidDescription:"Embedded WebView, packaged offline home, and direct browsing from the native address bar.",
      cloudDescription:"Durable Objects + Queues for tasks, leases, checkpoints and wake events.",
      githubDescription:"Ephemeral Linux runners for bounded CPU_BATCH tasks; not for persistent browser sessions.",
      browserRunDescription:"Short-lived cloud browser sessions, separate from CPU workers.",
      topologyTitle:"Cross-platform execution flow", topologyLocal:"Human browsing · Offline home · Control surface",
      noVpsTitle:"No permanent VPS required", noVpsDescription:"The architecture can use a serverless control plane, ephemeral runners and the local Android device. A VPS or Linux node remains an optional specialist substrate, not a prerequisite.",
      deviceStateTitle:"Device status", appBundle:"Packaged app assets", internetState:"Internet connection", cloudHealth:"Cloudflare health", browserWorker:"Browser worker heartbeat",
      honestyNote:"MNCF services are not live-connected yet. This surface reports implementation and activation state honestly; it does not invent an online status.",
      networkTitle:"Network access & Proxy", networkDescription:"Explicit routing policy by execution scope, with no silent direct fallback on route failure.",
      proxyStatus:"No active Proxy routes", proxyStatusDescription:"Policy source exists in the repository; no live API or provider is connected.",
      proxyNoSecrets:"Proxy credentials never enter the APK or local storage. Resolve them server-side through a Vault lease.",
      scopeTitle:"Routing scopes", vaultTitle:"Central secure Vault",
      vaultDescription:"Encrypted storage and short-lived secret references. Secret values are never displayed in the UI.",
      vaultBrokerTitle:"Vault Broker", vaultBrokerDescription:"The central code supports encryption, owner/scope/purpose binding, time-limited leases, revocation and audit. A Worker deployment and protected environment keys are still required.",
      securityBoundary:"Security boundary", securityBoundaryDescription:"Do not enter passwords or API keys here. The APK contains no Cloudflare Admin Key, GitHub App private key or Proxy credentials.",
      extensionsTitle:"Browsers & Plugins", extensionsDescription:"Connect Chrome, Edge and Firefox through companion extensions and one permission broker.",
      chromeExtensionDescription:"Chromium Manifest V3 companion package for local extraction.", edgeExtensionDescription:"Chromium-compatible companion package with Edge validation.", firefoxExtensionDescription:"Gecko WebExtensions package with Firefox background compatibility.",
      extractionSourcesTitle:"Extraction sources", extractionSourcesDescription:"Active Tab · Tabs · Bookmarks · History · Downloads. Results stay local and export only when requested.",
      permissionBoundaryTitle:"Access permissions", permissionBoundaryDescription:"Tabs/history/bookmarks/downloads and host access are requested only when needed. Passwords, cookies and session tokens are never extracted.",
      extensionAndroidNote:"Desktop extensions are separate from Android WebView; Android uses its native Plugin Fabric and secure import path.",
      appearanceTitle:"Appearance and workspace settings", appearanceDescription:"Change lighting, accent color, font size, language and home-page copy. Preferences stay on this device.",
      themeLabel:"Theme", accentLabel:"Accent color", fontLabel:"Font size", languageLabel:"Interface language",
      textEditorTitle:"Edit home-page copy", headlineLabel:"Main heading", subtitleLabel:"Description",
      previewLabel:"Live preview", saveButton:"Save changes", resetButton:"Reset defaults",
      footerTrust:"Offline-first UI · No secrets in APK · No false live status",
      saved:"Appearance preferences saved on this device.", reset:"Default preferences restored."
    },
    fa: {
      localReady:"موتور محلی آماده است", cloudPending:"خدمات ابری در انتظار فعال‌سازی",
      navMesh:"شبکه و اجرا", navNetwork:"پروکسی و شبکه", navVault:"خزانه امن", navExtensions:"مرورگرها و افزونه‌ها", navAppearance:"ظاهر و شخصی‌سازی",
      runtimeTitle:"نقشه اجرای توزیع‌شده", runtimeDescription:"هر پلتفرم نقش مشخصی دارد؛ هیچ گره‌ای بدون شواهد زنده آماده اعلام نمی‌شود.",
      androidDescription:"WebView داخلی، صفحه خانگی آفلاین در APK و مرور مستقیم از نوار آدرس بومی.",
      cloudDescription:"Durable Objects و Queues برای وظایف، اجاره‌ها، نقاط بازیابی و رویدادها.",
      githubDescription:"اجراکننده‌های موقت Linux برای وظایف محدود CPU_BATCH؛ نه برای نشست دائمی مرورگر.",
      browserRunDescription:"نشست‌های کوتاه‌مدت مرورگر ابری، جدا از کارگرهای CPU.",
      topologyTitle:"جریان اجرای چندسکویی", topologyLocal:"مرور انسانی · صفحه آفلاین · پنل کنترل",
      noVpsTitle:"بدون نیاز به VPS دائمی", noVpsDescription:"معماری با کنترل‌پلین serverless، اجراکننده‌های موقت و دستگاه Android محلی کار می‌کند. VPS یا Linux node فقط گزینه تخصصی است، نه پیش‌نیاز.",
      deviceStateTitle:"وضعیت دستگاه", appBundle:"دارایی‌های محلی برنامه", internetState:"اتصال اینترنت", cloudHealth:"سلامت Cloudflare", browserWorker:"ضربان Browser Worker",
      honestyNote:"هنوز اتصال زنده به سرویس‌های MNCF وجود ندارد. این رابط وضعیت واقعی کد و فعال‌سازی را نشان می‌دهد.",
      networkTitle:"دسترسی شبکه و Proxy", networkDescription:"سیاست مسیریابی روشن برای هر حوزه اجرا و بدون برگشت پنهانی به اتصال مستقیم.",
      proxyStatus:"هیچ مسیر Proxy فعالی وجود ندارد", proxyStatusDescription:"کد سیاست در مخزن وجود دارد؛ API زنده یا ارائه‌دهنده‌ای متصل نیست.",
      proxyNoSecrets:"اعتبارنامه‌های Proxy وارد APK یا حافظه محلی نمی‌شوند؛ فقط از سمت سرور با Vault lease دریافت می‌شوند.",
      scopeTitle:"حوزه‌های مسیریابی", vaultTitle:"خزانه امن مرکزی",
      vaultDescription:"ذخیره‌سازی رمزنگاری‌شده و ارجاع‌های کوتاه‌مدت؛ مقدار کلیدها در رابط نمایش داده نمی‌شود.",
      vaultBrokerTitle:"Vault Broker", vaultBrokerDescription:"کد مرکزی از رمزنگاری، اتصال مالک/حوزه/هدف، lease زمان‌دار، لغو و ممیزی پشتیبانی می‌کند. انتشار Worker و کلیدهای محافظت‌شده هنوز لازم است.",
      securityBoundary:"مرز امنیتی", securityBoundaryDescription:"رمز عبور یا API key وارد نکنید. APK شامل کلید ادمین Cloudflare یا کلید خصوصی GitHub یا اطلاعات Proxy نیست.",
      extensionsTitle:"مرورگرها و افزونه‌ها", extensionsDescription:"اتصال Chrome و Edge و Firefox با افزونه‌های همراه و مدیریت یکپارچه مجوزها.",
      chromeExtensionDescription:"بسته Chromium Manifest V3 برای استخراج محلی.", edgeExtensionDescription:"بسته سازگار با Chromium با آزمون ویژه Edge.", firefoxExtensionDescription:"بسته WebExtensions برای Gecko با سازگاری پس‌زمینه Firefox.",
      extractionSourcesTitle:"منابع استخراج", extractionSourcesDescription:"Active Tab · Tabs · Bookmarks · History · Downloads. نتایج محلی می‌مانند و فقط با درخواست کاربر صادر می‌شوند.",
      permissionBoundaryTitle:"مجوزهای دسترسی", permissionBoundaryDescription:"مجوز تب‌ها و تاریخچه و نشانک‌ها و دانلودها و دامنه‌ها فقط هنگام نیاز درخواست می‌شود. رمزها و Cookie و توکن نشست استخراج نمی‌شوند.",
      extensionAndroidNote:"افزونه‌های دسکتاپ از Android WebView جدا هستند؛ Android از Plugin Fabric بومی و مسیر واردسازی امن استفاده می‌کند.",
      appearanceTitle:"ظاهر و تنظیمات محیط کار", appearanceDescription:"نور، رنگ، اندازه قلم، زبان و متن صفحه اصلی را تغییر دهید؛ تنظیمات روی همین دستگاه ذخیره می‌شوند.",
      themeLabel:"حالت نمایش", accentLabel:"رنگ اصلی", fontLabel:"اندازه قلم", languageLabel:"زبان رابط",
      textEditorTitle:"ویرایش متن صفحه اصلی", headlineLabel:"عنوان اصلی", subtitleLabel:"توضیح",
      previewLabel:"پیش‌نمایش زنده", saveButton:"ذخیره تغییرات", resetButton:"بازنشانی پیش‌فرض",
      footerTrust:"رابط آفلاین‌محور · بدون اسرار در APK · بدون ادعای اتصال زنده",
      saved:"تنظیمات ظاهر روی این دستگاه ذخیره شد.", reset:"تنظیمات پیش‌فرض بازیابی شد."
    }
  };
  let settings = { ...defaults };
  const $ = selector => document.querySelector(selector);
  function safeRead() {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (!stored) return { ...defaults };
      const parsed = JSON.parse(stored);
      return {
        theme: ["dark","light","system"].includes(parsed.theme) ? parsed.theme : defaults.theme,
        accent: ["cyan","violet","emerald","amber","rose"].includes(parsed.accent) ? parsed.accent : defaults.accent,
        fontScale: Math.min(125,Math.max(90,Number(parsed.fontScale)||100)),
        language: ["ar","en","fa"].includes(parsed.language) ? parsed.language : defaults.language,
        headline: typeof parsed.headline === "string" ? parsed.headline.slice(0,60) : defaults.headline,
        subtitle: typeof parsed.subtitle === "string" ? parsed.subtitle.slice(0,180) : defaults.subtitle
      };
    } catch { return { ...defaults }; }
  }
  function applyTheme() {
    const mode = settings.theme === "system"
      ? (window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark")
      : settings.theme;
    document.documentElement.dataset.theme = mode;
    document.documentElement.dataset.accent = settings.accent;
    document.documentElement.style.setProperty("--scale", String(settings.fontScale / 100));
  }
  function applyLanguage() {
    const lang = settings.language;
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "en" ? "ltr" : "rtl";
    document.querySelectorAll("[data-i18n]").forEach(node => {
      const key = node.dataset.i18n;
      if (translations[lang] && translations[lang][key]) node.textContent = translations[lang][key];
    });
  }
  function applyText() {
    $("#headline").textContent = settings.headline;
    $("#subtitle").textContent = settings.subtitle;
    $("#headlineInput").value = settings.headline;
    $("#subtitleInput").value = settings.subtitle;
    $("#previewHeadline").textContent = settings.headline;
  }
  function applySettings() {
    applyTheme();
    applyLanguage();
    applyText();
    $("#themeSelect").value = settings.theme;
    $("#languageSelect").value = settings.language;
    $("#fontScale").value = String(settings.fontScale);
    $("#fontScaleValue").value = settings.fontScale + "%";
    document.querySelectorAll(".accent-choice").forEach(button => {
      button.classList.toggle("selected", button.dataset.accent === settings.accent);
      button.setAttribute("aria-pressed", button.dataset.accent === settings.accent ? "true" : "false");
    });
  }
  function saveSettings() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
      $("#settingsFeedback").textContent = translations[settings.language].saved;
    } catch {
      $("#settingsFeedback").textContent = "Local storage unavailable; changes apply only until the app closes.";
    }
  }
  function selectTab(tabName) {
    document.querySelectorAll(".tab").forEach(button => {
      const active = button.dataset.tab === tabName;
      button.classList.toggle("active", active);
      button.setAttribute("aria-selected", active ? "true" : "false");
    });
    document.querySelectorAll(".tab-panel").forEach(panel => {
      const active = panel.dataset.panel === tabName;
      panel.classList.toggle("active", active);
      panel.hidden = !active;
    });
  }
  function updateInternetStatus() {
    const online = navigator.onLine === true;
    $("#internetStatus").textContent = online ? "ONLINE" : "OFFLINE";
    $("#internetStatus").className = online ? "value-ok" : "value-pending";
    $("#footerNetwork").textContent = "DEVICE NETWORK: " + (online ? "ONLINE" : "OFFLINE");
  }
  const browserRunState = {
    token: null,
    sessionId: null,
    targetId: null,
    liveViewUrl: null,
    busy: false,
  };
  const BROWSER_RUN_WORKER = "https://midad-continuity-ledger.midadbot.workers.dev";
  const BROWSER_RUN_CONTROL_API = "https://froegigfmpmvtecztfbf.supabase.co/functions/v1/midad_control_room";

  function browserRunFeedback(message, isError = false) {
    const node = $("#browserRunFeedback");
    if (node) {
      node.textContent = message;
      node.classList.toggle("error", isError);
    }
  }
  function browserRunButtons() {
    const connected = Boolean(browserRunState.token);
    const active = Boolean(browserRunState.sessionId);
    $("#browserRunConnect").disabled = browserRunState.busy;
    $("#browserRunDisconnect").hidden = !connected;
    $("#browserRunStart").disabled = browserRunState.busy || !connected || active || !navigator.onLine;
    $("#browserRunRefresh").disabled = browserRunState.busy || !connected || !active || !navigator.onLine;
    $("#browserRunClose").disabled = browserRunState.busy || !connected || !active || !navigator.onLine;
  }
  function browserRunStateLabel(state, detail) {
    const status = $("#browserRunStatus");
    const card = $("#browserRunRuntimeCard");
    const cardState = $("#browserRunCardState");
    const cardFoot = $("#browserRunCardFoot");
    status.textContent = state;
    status.className = "state-label " + (state === "CONNECTED" || state === "RUNNING" ? "verified" : "pending");
    card.dataset.browserRunState = state.toLowerCase();
    cardState.textContent = state;
    cardState.className = "state-label " + (state === "RUNNING" ? "verified" : "pending");
    cardFoot.textContent = detail || state;
    browserRunButtons();
  }
  function clearBrowserRunView() {
    browserRunState.sessionId = null;
    browserRunState.targetId = null;
    browserRunState.liveViewUrl = null;
    $("#browserRunSessionInfo").hidden = true;
    $("#browserRunSessionInfo").textContent = "";
    $("#browserRunLiveViewShell").hidden = true;
    $("#browserRunLiveViewFrame").removeAttribute("src");
    $("#browserRunOpenLiveView").hidden = true;
    $("#browserRunOpenLiveView").removeAttribute("href");
    browserRunStateLabel(browserRunState.token ? "OWNER AUTHENTICATED" : "NOT CONNECTED", "IDLE · NO SESSION");
  }
  async function browserRunNativeRequest(command) {
    if (!window.midadNative || typeof window.midadNative.postMessage !== "function") {
      throw new Error("ANDROID_KEYSTORE_BRIDGE_UNAVAILABLE");
    }
    const module = await import("./native-agent-bridge.mjs");
    const bridge = module.createNativeAgentBridge();
    try { return await bridge.request(command); }
    finally { bridge.close(); }
  }
  async function browserRunObtainSession(force = false) {
    if (browserRunState.token && !force) return browserRunState.token;
    const input = $("#browserRunAccessKey");
    const accessKey = input?.value?.trim() || "";
    const data = await browserRunNativeRequest({
      type: "authenticateBrowserRun",
      accessKey,
    });
    if (!data?.token || typeof data.token !== "string") {
      throw new Error(data?.error || "MIDAD_LOGIN_REQUIRED");
    }
    if (input && accessKey) input.value = "";
    browserRunState.token = data.token;
    return browserRunState.token;
  }
  async function browserRunApi(path, fields = {}, retry = true) {
    const token = await browserRunObtainSession();
    const response = await fetch(BROWSER_RUN_WORKER + path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...fields, session_token: token }),
    });
    const data = await response.json().catch(() => ({}));
    if (response.status === 401 && retry) {
      browserRunState.token = null;
      return browserRunApi(path, fields, false);
    }
    if (!response.ok || data.ok !== true) throw new Error(data.error || ("HTTP " + response.status));
    return data;
  }
  function renderBrowserRunView(data, refreshOnly = false) {
    if (data.session_id) browserRunState.sessionId = data.session_id;
    if (data.target_id) browserRunState.targetId = data.target_id;
    if (data.live_view_url) {
      const liveUrl = new URL(data.live_view_url);
      if (liveUrl.protocol !== "https:" || liveUrl.hostname !== "live.browser.run") {
        throw new Error("LIVE_VIEW_URL_REJECTED");
      }
      browserRunState.liveViewUrl = liveUrl.toString();
      const frame = $("#browserRunLiveViewFrame");
      frame.src = browserRunState.liveViewUrl;
      frame.referrerPolicy = "no-referrer";
      const openLink = $("#browserRunOpenLiveView");
      openLink.href = browserRunState.liveViewUrl;
      openLink.rel = "noopener noreferrer";
      openLink.target = "_blank";
      openLink.hidden = false;
      $("#browserRunLiveViewShell").hidden = false;
    }
    const sessionInfo = $("#browserRunSessionInfo");
    const title = data.title || "Cloudflare Browser Run";
    const host = data.target_host || (() => {
      try { return new URL(data.url || $("#browserRunTarget").value).hostname; } catch { return "remote browser"; }
    })();
    sessionInfo.textContent = title + " · " + host + (data.session_id ? " · " + data.session_id : "");
    sessionInfo.hidden = false;
    browserRunStateLabel("RUNNING", host + " · LIVE");
    browserRunFeedback(refreshOnly
      ? "تم تجديد رابط Live View. الرابط مؤقت؛ استخدم التجديد عند انتهاء صلاحيته."
      : "بدأت جلسة Browser Run التفاعلية. يمكنك التحكم بالصفحة من Live View.");
  }
  async function browserRunRefreshView() {
    if (!browserRunState.sessionId) return;
    browserRunState.busy = true; browserRunButtons();
    try {
      const data = await browserRunApi("/v1/browser/ui/refresh", { session_id: browserRunState.sessionId });
      renderBrowserRunView(data, true);
    } catch (error) {
      browserRunFeedback(String(error.message || error), true);
    } finally {
      browserRunState.busy = false; browserRunButtons();
    }
  }
  async function browserRunCheckStatus() {
    const data = await browserRunApi("/v1/browser/ui/status");
    if (!data.active) {
      clearBrowserRunView();
      if (data.expired) browserRunFeedback("انتهت الجلسة السابقة تلقائياً. يمكنك بدء جلسة جديدة.");
      return;
    }
    browserRunState.sessionId = data.session_id;
    browserRunState.targetId = data.target_id || null;
    $("#browserRunTarget").value = $("#browserRunTarget").value || ("https://" + data.target_host + "/");
    await browserRunRefreshView();
  }
  async function browserRunConnect() {
    browserRunState.busy = true; browserRunButtons();
    try {
      await browserRunObtainSession();
      browserRunStateLabel("OWNER AUTHENTICATED", "IDLE · NO SESSION");
      browserRunFeedback("تم التحقق من جلسة Control Room؛ يتم فحص جلسات Browser Run الحالية.");
      await browserRunCheckStatus();
      browserRunFeedback(browserRunState.sessionId
        ? "تمت استعادة جلسة Browser Run السابقة."
        : "الاتصال آمن وجاهز. اضغط تشغيل جلسة تفاعلية لبدء Browser Run.");
    } catch (error) {
      browserRunState.token = null;
      browserRunStateLabel("AUTH REQUIRED", "LOGIN REQUIRED");
      browserRunFeedback(String(error.message || error), true);
    } finally {
      browserRunState.busy = false; browserRunButtons();
    }
  }
  async function browserRunStart() {
    browserRunState.busy = true; browserRunButtons();
    try {
      const target = $("#browserRunTarget").value.trim();
      const allowedHosts = [...new Set($("#browserRunAllowedHosts").value.split(",").map(value => value.trim().toLowerCase()).filter(Boolean))];
      const data = await browserRunApi("/v1/browser/ui/start", { target_url: target, allowed_hosts: allowedHosts });
      renderBrowserRunView(data);
    } catch (error) {
      browserRunFeedback(String(error.message || error), true);
    } finally {
      browserRunState.busy = false; browserRunButtons();
    }
  }
  async function browserRunClose() {
    if (!browserRunState.sessionId) return;
    browserRunState.busy = true; browserRunButtons();
    try {
      await browserRunApi("/v1/browser/ui/close", { session_id: browserRunState.sessionId });
      clearBrowserRunView();
      browserRunFeedback("أُغلقت جلسة Browser Run وتم تحرير المورد السحابي.");
    } catch (error) {
      browserRunFeedback(String(error.message || error), true);
    } finally {
      browserRunState.busy = false; browserRunButtons();
    }
  }
  async function browserRunDisconnect() {
    if (browserRunState.sessionId) {
      const confirmed = window.confirm("توجد جلسة Browser Run مفتوحة. هل تريد إغلاقها قبل قطع الاتصال؟");
      if (confirmed) await browserRunClose();
    }
    browserRunState.token = null;
    clearBrowserRunView();
    browserRunStateLabel("NOT CONNECTED", "OWNER SESSION DISCONNECTED");
    browserRunFeedback("تم قطع جلسة الربط المحلية. أي جلسة سحابية لم تُغلق ستنتهي وفق مهلة Cloudflare.");
  }
  function initBrowserRun() {
    $("#browserRunConnect").addEventListener("click", browserRunConnect);
    $("#browserRunStart").addEventListener("click", browserRunStart);
    $("#browserRunRefresh").addEventListener("click", browserRunRefreshView);
    $("#browserRunClose").addEventListener("click", browserRunClose);
    $("#browserRunDisconnect").addEventListener("click", browserRunDisconnect);
    browserRunButtons();
    browserRunStateLabel("NOT CONNECTED", "OWNER ACCESS KEY REQUIRED");
    browserRunFeedback("أدخل مفتاح وصول MIDAD الموجود لديك ثم اضغط ربط الجلسة. لا حاجة إلى Telegram أو OTP.");
  }

  function initGitHubWorkbench() {
    const loadButton = $("#githubWorkbenchLoad");
    const repoInput = $("#githubRepositoryInput");
    const branchSelect = $("#githubBranchSelect");
    const feedback = $("#githubWorkbenchFeedback");
    if (!loadButton || !repoInput || !branchSelect || !feedback) return;
    let api = null;
    let loadedRepository = null;
    const message = (value, error = false) => {
      feedback.textContent = value;
      feedback.classList.toggle("error", error);
      $("#githubWorkbenchState").textContent = error ? "BLOCKED · READ-ONLY" : "READ-ONLY · PUBLIC API";
    };
    const clear = element => { while (element.firstChild) element.removeChild(element.firstChild); };
    const node = (tag, className, value) => {
      const element = document.createElement(tag);
      if (className) element.className = className;
      if (value !== undefined) element.textContent = value;
      return element;
    };
    const safeDate = value => {
      if (!value) return "Date unavailable";
      const date = new Date(value);
      return Number.isNaN(date.getTime()) ? "Date unavailable" : date.toLocaleString();
    };
    const safeLink = (url, label) => {
      const link = node("a", "github-result-link", label);
      try {
        const parsed = new URL(url);
        if (parsed.protocol !== "https:" || parsed.hostname !== "github.com") throw new Error("unsafe");
        link.href = parsed.href;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
      } catch {
        link.removeAttribute("href");
        link.setAttribute("aria-disabled", "true");
      }
      return link;
    };
    const renderRepository = repository => {
      const box = $("#githubRepositorySummary");
      clear(box);
      box.hidden = false;
      box.append(node("b", "", repository.full_name),
        node("p", "", repository.description || "No description provided."),
        node("div", "github-repo-metrics", "★ " + repository.stars + "  ·  Forks " + repository.forks + "  ·  Open issues " + repository.open_issues),
        safeLink(repository.url, "Open on GitHub ↗"));
    };
    const renderTree = result => {
      const box = $("#githubFileTree");
      clear(box);
      $("#githubTreeCount").textContent = String(result.entries.length) + (result.truncated ? "+" : "");
      if (!result.entries.length) box.append(node("p", "muted-note", "No files found for this branch."));
      result.entries.forEach(entry => {
        if (entry.type !== "blob") return;
        const button = node("button", "github-file-item", "▤  " + entry.path);
        button.type = "button";
        button.addEventListener("click", () => previewFile(entry.path));
        box.append(button);
      });
      if (result.truncated) box.append(node("p", "muted-note", "Tree truncated at 200 entries. Use GitHub for full navigation."));
    };
    const renderList = (containerId, items, countId, kind) => {
      const box = $("#" + containerId);
      clear(box);
      $("#" + countId).textContent = String(items.length);
      if (!items.length) box.append(node("p", "muted-note", "No " + kind + " found."));
      items.forEach(item => {
        const card = node("article", "github-result-card");
        const title = kind === "pull requests" ? "#" + item.number + " · " + item.title : item.title;
        const status = kind === "pull requests" ? item.state.toUpperCase() :
          String(item.status).toUpperCase() + (item.conclusion ? " · " + String(item.conclusion).toUpperCase() : "");
        card.append(node("b", "", title), node("span", "github-result-state", status),
          node("small", "", (item.branch || "branch unknown") + " · " + safeDate(item.updated_at || item.created_at)));
        if (item.url) card.append(safeLink(item.url, kind === "pull requests" ? "Review PR ↗" : "View run ↗"));
        if (kind === "workflow runs" && Number.isSafeInteger(item.id)) {
          const details = node("button", "secondary-btn github-job-details-button", "تفاصيل المهام");
          details.type = "button";
          details.addEventListener("click", () => loadWorkflowJobs(item));
          card.append(details);
        }
        box.append(card);
      });
    };
    async function loadWorkflowJobs(run) {
      const panel = $("#githubWorkflowJobDetails");
      panel.hidden = false;
      $("#githubWorkflowJobTitle").textContent = run.title || run.name || "Workflow jobs";
      const box = $("#githubWorkflowJobs");
      clear(box);
      box.append(node("p", "muted-note", "Loading job details…"));
      try {
        const result = await api.listWorkflowRunJobs(loadedRepository, run.id);
        clear(box);
        if (!result.items.length) box.append(node("p", "muted-note", "No jobs returned for this workflow run."));
        result.items.forEach(job => {
          const card = node("article", "github-result-card");
          card.append(node("b", "", job.name),
            node("span", "github-result-state", job.status.toUpperCase() + (job.conclusion ? " · " + job.conclusion.toUpperCase() : "")));
          if (job.started_at) card.append(node("small", "", "Started · " + safeDate(job.started_at)));
          job.steps.forEach(step => card.append(node("small", "", step.status.toUpperCase() + " · " + step.name)));
          box.append(card);
        });
        message("Workflow job details loaded (read-only).");
        const artifactBox = $("#githubWorkflowArtifacts");
        clear(artifactBox);
        try {
          const artifacts = await api.listWorkflowRunArtifacts(loadedRepository, run.id);
          $("#githubArtifactCount").textContent = String(artifacts.items.length);
          if (!artifacts.items.length) artifactBox.append(node("p", "muted-note", "No unexpired artifacts are available for this run."));
          artifacts.items.forEach(artifact => {
            const card = node("article", "github-result-card");
            const size = artifact.size_in_bytes >= 1048576
              ? (artifact.size_in_bytes / 1048576).toFixed(2) + " MB"
              : Math.round(artifact.size_in_bytes / 1024) + " KB";
            card.append(node("b", "", artifact.name),
              node("small", "", size + " · " + (artifact.expires_at ? "Expires " + safeDate(artifact.expires_at) : "Expiry unavailable")));
            if (artifact.url) card.append(safeLink(artifact.url, "Open artifact ↗"));
            artifactBox.append(card);
          });
        } catch (artifactError) {
          $("#githubArtifactCount").textContent = "!";
          artifactBox.append(node("p", "muted-note", "Artifact inventory unavailable: " + (artifactError.message || "UNKNOWN_ERROR")));
        }
      } catch (error) {
        clear(box);
        box.append(node("p", "muted-note", "تعذر تحميل تفاصيل التشغيل: " + (error.message || "UNKNOWN_ERROR")));
        message("تعذر تحميل تفاصيل GitHub Actions.", true);
      }
    }

    const renderCommits = commits => {
      const box = $("#githubCommitHistory");
      clear(box);
      $("#githubCommitCount").textContent = String(commits.length);
      if (!commits.length) box.append(node("p", "muted-note", "No commits found."));
      commits.forEach(commit => {
        const card = node("article", "github-result-card");
        card.append(node("b", "", commit.message || "Untitled commit"),
          node("small", "", commit.author + " · " + safeDate(commit.date)),
          node("small", "github-commit-sha", commit.short_sha));
        if (commit.url) card.append(safeLink(commit.url, "View commit ↗"));
        box.append(card);
      });
    };
    const renderCompare = result => {
      $("#githubCompareState").textContent = result.status.toUpperCase();
      $("#githubCompareSummary").textContent =
        result.ahead_by + " commits ahead · " + result.behind_by + " commits behind · " +
        result.files.length + " changed files" + (result.truncated ? " · display truncated" : "");
      const box = $("#githubCompareFiles");
      clear(box);
      if (!result.files.length) box.append(node("p", "muted-note", "No file-level diff available for this comparison."));
      result.files.forEach(file => {
        const card = node("article", "github-result-card");
        card.append(node("b", "", file.filename),
          node("span", "github-result-state", file.status.toUpperCase() + " · +" + file.additions + " / -" + file.deletions));
        if (file.patch) card.append(node("pre", "github-diff-patch", file.patch));
        else card.append(node("small", "muted-note", "Patch unavailable for this file (binary or large diff)."));
        box.append(card);
      });
    };
    async function compareBranches() {
      const button = $("#githubCompareButton");
      if (!loadedRepository || button.disabled) return;
      button.disabled = true;
      $("#githubCompareState").textContent = "LOADING";
      try {
        const base = $("#githubCompareBase").value;
        const head = $("#githubCompareHead").value;
        const result = await api.compareBranches(loadedRepository, base, head);
        renderCompare(result);
        message("Branch comparison loaded. Diff content is untrusted text; no code is executed.");
      } catch (error) {
        $("#githubCompareState").textContent = "BLOCKED";
        $("#githubCompareSummary").textContent = "تعذرت المقارنة: " + (error.message || "UNKNOWN_ERROR");
        message("تعذرت مقارنة الفروع.", true);
      } finally {
        button.disabled = false;
      }
    }

    async function previewFile(path) {
      try {
        message("Loading source file: " + path);
        const file = await api.getFileContent(loadedRepository, path, branchSelect.value);
        $("#githubPreviewPath").textContent = file.path + " · " + file.size + " bytes";
        $("#githubPreviewContent").textContent = file.content;
        $("#githubFilePreview").hidden = false;
        message("Source preview loaded. Content is untrusted data; no commands are executed.");
      } catch (error) {
        message(error.message === "GITHUB_FILE_TOO_LARGE" ? "الملف أكبر من حد المعاينة (512KB)." :
          "تعذرت معاينة الملف: " + (error.message || "UNKNOWN_ERROR"), true);
      }
    }
    async function load() {
      if (loadButton.disabled) return;
      loadButton.disabled = true;
      $("#githubFilePreview").hidden = true;
      message("Connecting to GitHub public API…");
      try {
        api ||= (await import("./midad-github-developer-workbench.mjs")).createGitHubWorkbench();
        const repoName = repoInput.value.trim();
        const repository = await api.getRepository(repoName);
        loadedRepository = repository.full_name;
        const selectedBranch = branchSelect.value || repository.default_branch;
        const [branches, prs, runs, commits, tree] = await Promise.all([
          api.listBranches(repoName),
          api.listPullRequests(repoName),
          api.listWorkflowRuns(repoName),
          api.listCommits(repoName, selectedBranch),
          api.getRepositoryTree(repoName, selectedBranch)
        ]);
        renderRepository(repository);
        clear(branchSelect);
        branches.forEach(item => {
          const option = node("option", "", item.name);
          option.value = item.name;
          branchSelect.append(option);
        });
        if (!branches.some(item => item.name === repository.default_branch)) {
          const option = node("option", "", repository.default_branch);
          option.value = repository.default_branch;
          branchSelect.prepend(option);
        }
        branchSelect.value = branches.some(item => item.name === selectedBranch) ? selectedBranch : repository.default_branch;
        const finalTree = tree.branch === branchSelect.value ? tree : await api.getRepositoryTree(repoName, branchSelect.value);
        renderTree(finalTree);
        renderList("githubPullRequests", prs, "githubPrCount", "pull requests");
        renderList("githubWorkflowRuns", runs.items, "githubRunCount", "workflow runs");
        renderCommits(commits);
        const compareBase = $("#githubCompareBase");
        const compareHead = $("#githubCompareHead");
        [compareBase, compareHead].forEach(select => {
          const previous = select.value;
          clear(select);
          branches.forEach(item => {
            const option = node("option", "", item.name);
            option.value = item.name;
            select.append(option);
          });
          select.value = branches.some(item => item.name === previous) ? previous : branchSelect.value;
        });
        compareHead.value = branches.find(item => item.name !== compareBase.value)?.name || "";
        $("#githubCompareButton").disabled = !compareHead.value || compareHead.value === compareBase.value;
        message("VERIFIED · Public repository data loaded (read-only).");
      } catch (error) {
        const messages = {
          GITHUB_REPOSITORY_INVALID: "صيغة المستودع غير صحيحة. استخدم owner/repo.",
          GITHUB_REPOSITORY_UNAVAILABLE: "المستودع غير متاح للعامة أو غير موجود.",
          GITHUB_PRIVATE_REPOSITORY_UNSUPPORTED: "هذا المسار يدعم المستودعات العامة فقط حالياً.",
          GITHUB_API_RATE_LIMITED: "GitHub API rate limit reached. انتظر إعادة ضبط الحصة.",
          GITHUB_NETWORK_UNAVAILABLE: "تعذر الاتصال بـ GitHub. تحقق من الإنترنت."
        };
        message(messages[error.message] || "تعذر تحميل بيانات GitHub: " + (error.message || "UNKNOWN_ERROR"), true);
      } finally {
        loadButton.disabled = false;
      }
    }
    loadButton.addEventListener("click", load);
    branchSelect.addEventListener("change", () => { if (loadedRepository) load(); });
    $("#githubPreviewClose").addEventListener("click", () => { $("#githubFilePreview").hidden = true; });
    $("#githubWorkflowJobClose").addEventListener("click", () => { $("#githubWorkflowJobDetails").hidden = true; });
    $("#githubCompareBase").addEventListener("change", () => {
      $("#githubCompareButton").disabled = !$("#githubCompareHead").value ||
        $("#githubCompareHead").value === $("#githubCompareBase").value;
    });
    $("#githubCompareHead").addEventListener("change", () => {
      $("#githubCompareButton").disabled = !$("#githubCompareHead").value ||
        $("#githubCompareHead").value === $("#githubCompareBase").value;
    });
    $("#githubCompareButton").addEventListener("click", compareBranches);
  }

  function bindEvents() {
    document.querySelectorAll(".tab").forEach(button => button.addEventListener("click", () => selectTab(button.dataset.tab)));
    $("#themeSelect").addEventListener("change", event => { settings.theme = event.target.value; applySettings(); });
    $("#languageSelect").addEventListener("change", event => { settings.language = event.target.value; applySettings(); });
    $("#fontScale").addEventListener("input", event => { settings.fontScale = Number(event.target.value); applySettings(); });
    document.querySelectorAll(".accent-choice").forEach(button => button.addEventListener("click", () => {
      settings.accent = button.dataset.accent; applySettings();
    }));
    $("#headlineInput").addEventListener("input", event => { settings.headline = event.target.value.slice(0,60); applyText(); });
    $("#subtitleInput").addEventListener("input", event => { settings.subtitle = event.target.value.slice(0,180); applyText(); });
    $("#saveAppearance").addEventListener("click", saveSettings);
    $("#resetAppearance").addEventListener("click", () => {
      settings = { ...defaults }; applySettings(); saveSettings();
      $("#settingsFeedback").textContent = translations[settings.language].reset;
    });
    $("#themeQuick").addEventListener("click", () => {
      settings.theme = settings.theme === "dark" ? "light" : "dark";
      applySettings(); saveSettings();
    });
    window.addEventListener("online", updateInternetStatus);
    window.addEventListener("offline", () => { updateInternetStatus(); browserRunButtons(); });
    if (window.matchMedia) {
      window.matchMedia("(prefers-color-scheme: light)").addEventListener?.("change", () => {
        if (settings.theme === "system") applyTheme();
      });
    }
  }
  async function initExtensionCenter() {
    const state = $("#extensionCenterState");
    const engine = $("#extensionTargetEngine");
    const store = $("#extensionStoreSelect");
    const output = $("#extensionCompatibilityResult");
    if (!engine || !store || !output) return;
    try {
      const registry = await import("./extension-center-registry.mjs");
      const nativeBridgeModule = await import("./native-agent-bridge.mjs");
      const openNativeManager = $("#openGeckoExtensionManager");
      openNativeManager?.addEventListener("click", async () => {
        const action = registry.resolveExtensionAction("open_geckoview_manager", store.value);
        if (!action.ok || engine.value !== "android_geckoview") {
          output.textContent = "BLOCKED · اختر Firefox Add-ons وAndroid GeckoView أولاً.";
          return;
        }
        try {
          const bridge = nativeBridgeModule.createNativeAgentBridge();
          try {
            await bridge.request({ type: "openGeckoExtensionManager" });
            output.textContent = "AVAILABLE · تم فتح مدير إضافات Firefox الأصلي. راجع مصدر XPI والصلاحيات قبل الموافقة.";
          } finally { bridge.close(); }
        } catch (error) {
          output.textContent = "BLOCKED · تعذر فتح محرك GeckoView: " + String(error?.code || error?.message || "native_bridge_unavailable");
        }
      });
      const render = () => {
        const result = registry.resolveExtensionCompatibility({
          storeId: store.value,
          targetEngine: engine.value
        });
        const engineLabel = engine.options[engine.selectedIndex]?.textContent || engine.value;
        const stateLabel = result.state || "BLOCKED";
        const detail = {
          webview_no_native_webextension_host: "Android WebView لا يدعم استضافة إضافات Chrome/Firefox الأصلية.",
          geckoview_does_not_run_chromium_extensions: "GeckoView لا يشغّل إضافات Chromium؛ يحتاج هذا المصدر إلى Chromium Runtime.",
          chromium_engine_required: "هذه الإضافة تحتاج محرك Chromium متوافقاً.",
          firefox_engine_required: "هذه الإضافة تحتاج محرك Firefox/Gecko متوافقاً.",
          geckoview_addon_support_must_be_verified_on_device: "التوافق مبدئي؛ يلزم اختبار تثبيت وتشغيل GeckoView على جهاز Android.",
          matching_engine_detected_runtime_installation_not_yet_verified: "المحرك مناسب مبدئياً، لكن التثبيت لم يُختبر بعد.",
          privileged_permission_requires_manual_security_review: "الإضافة تطلب صلاحية حساسة؛ أوقف التثبيت لحين مراجعة أمنية."
        }[result.reason] || result.reason || "التوافق غير معروف؛ تم إيقاف التثبيت افتراضياً.";
        output.replaceChildren();
        const title = document.createElement("b");
        title.textContent = stateLabel + " · " + engineLabel;
        const description = document.createElement("span");
        description.textContent = detail;
        output.append(title, description);
        state.textContent = result.ok ? stateLabel + " · COMPATIBILITY ONLY" : stateLabel;
        state.className = "state-label " + (result.ok ? "pending" : "pending");
      };
      engine.addEventListener("change", render);
      store.addEventListener("change", render);
      render();
    } catch {
      state.textContent = "BLOCKED · REGISTRY UNAVAILABLE";
      output.textContent = "تعذّر تحميل سجل التوافق؛ لن يتم تفعيل التثبيت.";
    }
  }

  function init() {
    settings = safeRead();
    applySettings();
    bindEvents();
    initBrowserRun();
    initExtensionCenter();
    initGitHubWorkbench();
    updateInternetStatus();
    selectTab("mesh");
  }
  document.addEventListener("DOMContentLoaded", init, { once: true });
})();
