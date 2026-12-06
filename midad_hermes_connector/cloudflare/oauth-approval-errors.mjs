export function classifyApprovalFailure(error, phase) {
  const message = String(error?.message || "");
  if (phase === "supabase_session" &&
      (message === "SUPABASE_SESSION_REQUIRED" || message === "SUPABASE_SESSION_INVALID")) {
    return { status: 401, error: "midad_sign_in_required", category: "authentication" };
  }
  if (phase === "approve_consent" && error?.name === "AuthorizationError") {
    return { status: 400, error: "consent_expired_or_invalid", category: "consent" };
  }
  return { status: 500, error: "authorization_service_error", category: "internal" };
}
