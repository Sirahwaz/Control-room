package ai.midad.browser;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.view.Gravity;
import android.view.inputmethod.EditorInfo;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import org.mozilla.geckoview.AllowOrDeny;
import org.mozilla.geckoview.ContentBlocking;
import org.mozilla.geckoview.GeckoResult;
import org.mozilla.geckoview.GeckoRuntime;
import org.mozilla.geckoview.GeckoRuntimeSettings;
import org.mozilla.geckoview.GeckoSession;
import org.mozilla.geckoview.GeckoView;
import org.mozilla.geckoview.WebExtension;
import org.mozilla.geckoview.WebExtensionController;

import java.util.Arrays;
import java.util.List;
import java.util.Locale;

public final class GeckoBrowserActivity extends Activity {
    private static final String DEFAULT_HOME = "https://www.mozilla.org/";
    private static final String AMO_HOME = "https://addons.mozilla.org/";
    private static final String EXTRA_URL = "midad.browser.gecko.initial_url";
    private static final String EXTRA_SMOKE = "midad.browser.gecko.smoke";
    private static final String GECKO_SMOKE_URI = "resource://android/assets/gecko-smoke.html";

    private static GeckoRuntime sharedRuntime;

    private GeckoSession session;
    private GeckoView geckoView;
    private WebExtensionController extensions;
    private EditText address;
    private TextView status;
    private boolean canGoBack;
    private boolean canGoForward;
    private boolean smokeMode;
    private String currentUrl = "";

    private static synchronized GeckoRuntime getSharedRuntime(Context context) {
        if (sharedRuntime == null) {
            ContentBlocking.Settings contentBlocking = new ContentBlocking.Settings.Builder()
                .safeBrowsing(ContentBlocking.SafeBrowsing.DEFAULT)
                .antiTracking(ContentBlocking.AntiTracking.DEFAULT)
                .cookieBehavior(ContentBlocking.CookieBehavior.ACCEPT_NON_TRACKERS)
                .enhancedTrackingProtectionLevel(ContentBlocking.EtpLevel.DEFAULT)
                .build();
            GeckoRuntimeSettings settings = new GeckoRuntimeSettings.Builder()
                .contentBlocking(contentBlocking)
                .extensionsProcessEnabled(true)
                .globalPrivacyControlEnabled(true)
                .build();
            sharedRuntime = GeckoRuntime.create(context.getApplicationContext(), settings);
        }
        return sharedRuntime;
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        buildUi();

        try {
            GeckoRuntime runtime = getSharedRuntime(this);
            extensions = runtime.getWebExtensionController();
            configureExtensionPrompts();
    
            session = new GeckoSession();
            session.setContentDelegate(new GeckoSession.ContentDelegate() {});
            session.setNavigationDelegate(new GeckoSession.NavigationDelegate() {
                @Override
                public GeckoResult<AllowOrDeny> onLoadRequest(
                    GeckoSession source,
                    GeckoSession.NavigationDelegate.LoadRequest request
                ) {
                    Uri requested = Uri.parse(request.uri);
                    String scheme = requested.getScheme();
                    if ("https".equalsIgnoreCase(scheme) || "http".equalsIgnoreCase(scheme)
                        || "moz-extension".equalsIgnoreCase(scheme)) {
                        return null;
                    }
                    if ("resource".equalsIgnoreCase(scheme)
                        && "android".equalsIgnoreCase(requested.getHost())
                        && "/assets/gecko-smoke.html".equals(requested.getPath())) {
                        return null;
                    }
                    status.setText("BLOCKED · unsupported navigation scheme");
                    return GeckoResult.fromValue(AllowOrDeny.DENY);
                }
    
                @Override
                public void onLocationChange(
                    GeckoSession source,
                    String url,
                    List<GeckoSession.PermissionDelegate.ContentPermission> permissions,
                    Boolean hasUserGesture
                ) {
                    if (url != null) {
                        currentUrl = url;
                        address.setText(url);
                        address.setSelection(address.getText().length());
                        status.setText("GECKOVIEW · " + (url.startsWith("https://") ? "HTTPS" : "HTTP"));
                    }
                }
    
                @Override
                public void onCanGoBack(GeckoSession source, boolean value) {
                    canGoBack = value;
                }
    
                @Override
                public void onCanGoForward(GeckoSession source, boolean value) {
                    canGoForward = value;
                }
            });
            session.setProgressDelegate(new GeckoSession.ProgressDelegate() {
                @Override
                public void onPageStop(GeckoSession source, boolean success) {
                    Uri current = Uri.parse(currentUrl == null || currentUrl.isEmpty() ? address.getText().toString() : currentUrl);
                    String marker = current.getHost() == null ? "unknown" : current.getHost();
                    if ("resource".equalsIgnoreCase(current.getScheme())) {
                        marker = "android" + current.getPath();
                    }
                    if (success) {
                        android.util.Log.i("MIDAD_BROWSER", "GECKOVIEW_PAGE_LOADED:" + marker);
                        if (smokeMode && GECKO_SMOKE_URI.equals(current.toString())) finish();
                    } else {
                        android.util.Log.e("MIDAD_BROWSER", "GECKOVIEW_PAGE_FAILED:" + marker);
                    }
                }
            });
            session.open(runtime);
            geckoView.setSession(session);
        } catch (RuntimeException error) {
            status.setText("FAILED · GeckoView engine unavailable");
            Toast.makeText(this, "تعذر تشغيل محرك Firefox؛ ارجع إلى WebView. " + safeError(error), Toast.LENGTH_LONG).show();
            finish();
            return;
        }

        smokeMode = getIntent() != null && getIntent().getBooleanExtra(EXTRA_SMOKE, false);
        if (smokeMode) {
            status.setText("GECKOVIEW · OFFLINE FIXTURE");
            currentUrl = GECKO_SMOKE_URI;
            session.loadUri(GECKO_SMOKE_URI);
        } else {
            String initial = getIntent() == null ? null : getIntent().getStringExtra(EXTRA_URL);
            loadAddress(initial == null || initial.trim().isEmpty() ? DEFAULT_HOME : initial);
        }
    }

    private void buildUi() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setPadding(dp(8), dp(8), dp(8), dp(8));
        root.setBackgroundColor(0xFF07131F);

        LinearLayout addressRow = new LinearLayout(this);
        addressRow.setGravity(Gravity.CENTER_VERTICAL);
        address = new EditText(this);
        address.setSingleLine(true);
        address.setTextColor(0xFFFFFFFF);
        address.setHintTextColor(0xFF9AB0C0);
        address.setHint("عنوان الموقع أو عبارة البحث");
        address.setImeOptions(EditorInfo.IME_ACTION_GO);
        addressRow.addView(address, new LinearLayout.LayoutParams(0, dp(48), 1f));
        addButton(addressRow, "اذهب", v -> loadAddress(address.getText().toString()));
        address.setOnEditorActionListener((view, actionId, event) -> {
            if (actionId == EditorInfo.IME_ACTION_GO) {
                loadAddress(address.getText().toString());
                return true;
            }
            return false;
        });
        root.addView(addressRow);

        LinearLayout actions = new LinearLayout(this);
        actions.setGravity(Gravity.CENTER_VERTICAL);
        addButton(actions, "رجوع", v -> { if (canGoBack && session != null) session.goBack(); });
        addButton(actions, "تقدم", v -> { if (canGoForward && session != null) session.goForward(); });
        addButton(actions, "تحديث", v -> { if (session != null) session.reload(); });
        addButton(actions, "متجر Firefox", v -> loadAddress(AMO_HOME));
        addButton(actions, "تثبيت XPI", v -> promptInstallFromAmo());
        addButton(actions, "إضافاتي", v -> showInstalledExtensions());
        root.addView(actions);

        status = new TextView(this);
        status.setTextColor(0xFF9AB0C0);
        status.setTextSize(11);
        status.setPadding(dp(4), dp(6), dp(4), dp(6));
        status.setText("GECKOVIEW · INITIALIZING");
        root.addView(status);

        geckoView = new GeckoView(this);
        root.addView(geckoView, new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f
        ));

        setContentView(root);
    }

    private void addButton(LinearLayout parent, String label, android.view.View.OnClickListener action) {
        Button button = new Button(this);
        button.setText(label);
        button.setTextSize(10);
        button.setOnClickListener(action);
        parent.addView(button, new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.WRAP_CONTENT, dp(46)
        ));
    }

    private void loadAddress(String input) {
        if (session == null || input == null) return;
        String value = input.trim();
        if (value.isEmpty()) return;
        String target;
        if (value.matches("(?i)^https?://.*")) {
            target = value;
        } else if (value.matches("(?i)^[a-z0-9.-]+\\.[a-z]{2,}([/:?#].*)?$")) {
            target = "https://" + value;
        } else {
            target = "https://www.google.com/search?q=" + Uri.encode(value);
        }
        Uri parsed = Uri.parse(target);
        String scheme = parsed.getScheme();
        if (!"https".equalsIgnoreCase(scheme) && !"http".equalsIgnoreCase(scheme)) {
            status.setText("BLOCKED · unsupported URL scheme");
            return;
        }
        currentUrl = target;
        session.loadUri(target);
    }

    private boolean isApprovedAmoXpiUrl(String raw) {
        try {
            Uri uri = Uri.parse(raw);
            String path = uri.getPath();
            return "https".equalsIgnoreCase(uri.getScheme())
                && "addons.mozilla.org".equalsIgnoreCase(uri.getHost())
                && uri.getPort() == -1
                && uri.getUserInfo() == null
                && uri.getFragment() == null
                && path != null
                && path.startsWith("/firefox/downloads/")
                && path.toLowerCase(Locale.ROOT).endsWith(".xpi");
        } catch (RuntimeException ignored) {
            return false;
        }
    }

    private void promptInstallFromAmo() {
        EditText packageUrl = new EditText(this);
        packageUrl.setSingleLine(true);
        packageUrl.setHint("https://addons.mozilla.org/firefox/downloads/...xpi");
        new AlertDialog.Builder(this)
            .setTitle("تثبيت إضافة Firefox")
            .setMessage("ألصق رابط حزمة XPI من addons.mozilla.org فقط. سيتحقق GeckoView من توقيع Mozilla ويطلب موافقتك على الصلاحيات.")
            .setView(packageUrl)
            .setPositiveButton("فحص وتثبيت", (dialog, which) -> installAmoPackage(packageUrl.getText().toString()))
            .setNegativeButton("إلغاء", null)
            .show();
    }

    private void installAmoPackage(String raw) {
        String packageUrl = raw == null ? "" : raw.trim();
        if (!isApprovedAmoXpiUrl(packageUrl)) {
            status.setText("BLOCKED · AMO HTTPS XPI URL required");
            Toast.makeText(this, "الرابط غير مقبول. استخدم رابط XPI مباشر من addons.mozilla.org عبر HTTPS.", Toast.LENGTH_LONG).show();
            return;
        }
        status.setText("PENDING · Mozilla signature and permission review");
        extensions.install(packageUrl, WebExtensionController.INSTALLATION_METHOD_MANAGER)
            .accept(
                new GeckoResult.Consumer<WebExtension>() {
                    @Override public void accept(WebExtension extension) {
                        runOnUiThread(() -> {
                            status.setText("VERIFIED · Firefox add-on installed");
                            Toast.makeText(GeckoBrowserActivity.this, "تم تثبيت: " + extension.id, Toast.LENGTH_LONG).show();
                        });
                    }
                },
                new GeckoResult.Consumer<Throwable>() {
                    @Override public void accept(Throwable error) {
                        runOnUiThread(() -> {
                            status.setText("FAILED · add-on installation rejected");
                            Toast.makeText(GeckoBrowserActivity.this, "فشل تثبيت الإضافة: " + safeError(error), Toast.LENGTH_LONG).show();
                        });
                    }
                }
            );
    }

    private void configureExtensionPrompts() {
        extensions.setPromptDelegate(new WebExtensionController.PromptDelegate() {
            @Override
            public GeckoResult<WebExtension.PermissionPromptResponse> onInstallPromptRequest(
                WebExtension extension,
                String[] permissions,
                String[] origins,
                String[] dataCollectionPermissions
            ) {
                GeckoResult<WebExtension.PermissionPromptResponse> result = new GeckoResult<>();
                if (!isApprovedExtensionMetadata(extension)) {
                    status.setText("BLOCKED · extension signature or blocklist review failed");
                    return GeckoResult.fromValue(
                        new WebExtension.PermissionPromptResponse(false, false, false)
                    );
                }
                WebExtension.MetaData metadata = extension.metaData;
                String displayName = metadata.name == null ? extension.id : metadata.name;
                String publisher = metadata.creatorName == null ? "غير متوفر" : metadata.creatorName;
                String version = metadata.version == null ? "غير متوفر" : metadata.version;
                String listing = metadata.amoListingUrl == null ? "غير متوفر" : metadata.amoListingUrl;
                String details = "الإضافة: " + displayName
                    + "\nالمعرّف: " + extension.id
                    + "\nالمطوّر المعلن: " + publisher
                    + "\nالإصدار: " + version
                    + "\nتوقيع Mozilla: " + signatureLabel(metadata.signedState)
                    + "\nحالة الحظر: " + blocklistLabel(metadata.blocklistState)
                    + "\nصفحة AMO: " + listing
                    + "\n\nالصلاحيات:\n" + join(permissions)
                    + "\n\nنطاقات المواقع:\n" + join(origins)
                    + "\n\nبيانات الاستخدام:\n" + join(dataCollectionPermissions)
                    + "\n\nالوصول إلى التصفح الخاص: غير ممنوح افتراضياً.";
                runOnUiThread(() -> new AlertDialog.Builder(GeckoBrowserActivity.this)
                    .setTitle("مراجعة صلاحيات الإضافة")
                    .setMessage(details)
                    .setPositiveButton("موافقة على الصلاحيات", (dialog, which) ->
                        result.complete(new WebExtension.PermissionPromptResponse(true, false, false)))
                    .setNegativeButton("رفض", (dialog, which) ->
                        result.complete(new WebExtension.PermissionPromptResponse(false, false, false)))
                    .setOnCancelListener(dialog ->
                        result.complete(new WebExtension.PermissionPromptResponse(false, false, false)))
                    .show());
                return result;
            }

            @Override
            public GeckoResult<AllowOrDeny> onOptionalPrompt(
                WebExtension extension,
                String[] permissions,
                String[] origins,
                String[] dataCollectionPermissions
            ) {
                return GeckoResult.deny();
            }

            @Override
            public GeckoResult<AllowOrDeny> onUpdatePrompt(
                WebExtension extension,
                String[] newPermissions,
                String[] newOrigins,
                String[] newDataCollectionPermissions
            ) {
                return GeckoResult.deny();
            }
        });
    }

    private boolean isApprovedExtensionMetadata(WebExtension extension) {
        if (extension == null || extension.metaData == null) return false;
        WebExtension.MetaData metadata = extension.metaData;
        boolean trustedSignature =
            metadata.signedState == WebExtension.SignedStateFlags.SIGNED
                || metadata.signedState == WebExtension.SignedStateFlags.PRIVILEGED;
        return trustedSignature
            && metadata.blocklistState == WebExtension.BlocklistStateFlags.NOT_BLOCKED
            && metadata.disabledFlags == 0;
    }

    private String signatureLabel(int state) {
        if (state == WebExtension.SignedStateFlags.SIGNED) return "SIGNED · Mozilla reviewed";
        if (state == WebExtension.SignedStateFlags.PRIVILEGED) return "PRIVILEGED · Mozilla signed";
        if (state == WebExtension.SignedStateFlags.PRELIMINARY) return "PRELIMINARY · review incomplete";
        return "UNKNOWN · rejected";
    }

    private String blocklistLabel(int state) {
        if (state == WebExtension.BlocklistStateFlags.NOT_BLOCKED) return "NOT_BLOCKED";
        if (state == WebExtension.BlocklistStateFlags.SOFTBLOCKED) return "SOFTBLOCKED";
        if (state == WebExtension.BlocklistStateFlags.BLOCKED) return "BLOCKED";
        if (state == WebExtension.BlocklistStateFlags.OUTDATED) return "OUTDATED";
        if (state == WebExtension.BlocklistStateFlags.VULNERABLE_UPDATE_AVAILABLE) return "VULNERABLE_UPDATE_AVAILABLE";
        if (state == WebExtension.BlocklistStateFlags.VULNERABLE_NO_UPDATE) return "VULNERABLE_NO_UPDATE";
        return "UNKNOWN · rejected";
    }
    private void showInstalledExtensions() {
        extensions.list().accept(
            new GeckoResult.Consumer<List<WebExtension>>() {
                @Override public void accept(List<WebExtension> installed) {
                    runOnUiThread(() -> {
                        if (installed == null || installed.isEmpty()) {
                            new AlertDialog.Builder(GeckoBrowserActivity.this)
                                .setTitle("إضافات Firefox")
                                .setMessage("لا توجد إضافات مثبتة في محرك GeckoView.")
                                .setPositiveButton("حسناً", null)
                                .show();
                            return;
                        }
                        String[] labels = new String[installed.size()];
                        for (int i = 0; i < installed.size(); i++) labels[i] = installed.get(i).id;
                        new AlertDialog.Builder(GeckoBrowserActivity.this)
                            .setTitle("إضافاتي · اختر لإلغاء التثبيت")
                            .setItems(labels, (dialog, index) -> uninstallExtension(installed.get(index)))
                            .setNegativeButton("إغلاق", null)
                            .show();
                    });
                }
            },
            new GeckoResult.Consumer<Throwable>() {
                @Override public void accept(Throwable error) {
                    runOnUiThread(() -> Toast.makeText(
                        GeckoBrowserActivity.this,
                        "تعذر قراءة الإضافات: " + safeError(error),
                        Toast.LENGTH_LONG
                    ).show());
                }
            }
        );
    }

    private void uninstallExtension(WebExtension extension) {
        new AlertDialog.Builder(this)
            .setTitle("إلغاء تثبيت الإضافة")
            .setMessage("هل تريد إزالة " + extension.id + " وبياناتها من محرك GeckoView؟")
            .setPositiveButton("إزالة", (dialog, which) -> extensions.uninstall(extension).accept(
                new GeckoResult.Consumer<Void>() {
                    @Override public void accept(Void ignored) {
                        runOnUiThread(() -> Toast.makeText(
                            GeckoBrowserActivity.this, "تمت إزالة الإضافة", Toast.LENGTH_SHORT
                        ).show());
                    }
                },
                new GeckoResult.Consumer<Throwable>() {
                    @Override public void accept(Throwable error) {
                        runOnUiThread(() -> Toast.makeText(
                            GeckoBrowserActivity.this, "تعذرت الإزالة: " + safeError(error), Toast.LENGTH_LONG
                        ).show());
                    }
                }
            ))
            .setNegativeButton("إلغاء", null)
            .show();
    }

    private String join(String[] values) {
        if (values == null || values.length == 0) return "لا توجد";
        return android.text.TextUtils.join(", ", Arrays.asList(values));
    }

    private String safeError(Throwable error) {
        if (error == null) return "unknown";
        String type = error.getClass().getSimpleName();
        return type.isEmpty() ? "request_failed" : type;
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    @Override
    protected void onStart() {
        super.onStart();
        if (session != null) session.setActive(true);
    }

    @Override
    protected void onStop() {
        if (session != null) session.setActive(false);
        super.onStop();
    }

    @Override
    public void onBackPressed() {
        if (canGoBack && session != null) {
            session.goBack();
            return;
        }
        super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        if (session != null) {
            session.close();
            session = null;
        }
        super.onDestroy();
    }
}
