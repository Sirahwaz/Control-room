function nonEmpty(value) {
  return typeof value === "string" && value.length > 0;
}

/**
 * Fail-closed authorization for MIDAD Forge's internal control-plane API.
 * Either supported MIDAD header may carry any configured MIDAD internal key;
 * the Supabase service-role key remains accepted only via Authorization.
 */
export function authorizeInternalRequest({
  ingestKey = "",
  autonomyKey = "",
  vaultAutonomyKey = "",
  serviceRoleKey = "",
  ingestHeader = "",
  autonomyHeader = "",
  authorizationHeader = "",
} = {}) {
  const configuredInternalKeys = [ingestKey, autonomyKey, vaultAutonomyKey].filter(nonEmpty);
  const hasConfiguredCredential = configuredInternalKeys.length > 0 || nonEmpty(serviceRoleKey);
  if (!hasConfiguredCredential) return false;

  const suppliedInternalKeys = [ingestHeader, autonomyHeader].filter(nonEmpty);
  const internalHeaderAuthorized = suppliedInternalKeys.some((supplied) =>
    configuredInternalKeys.some((configured) => supplied === configured)
  );
  if (internalHeaderAuthorized) return true;

  const bearer = typeof authorizationHeader === "string"
    ? authorizationHeader.trim().replace(/^Bearer[ \t]+/i, "").trim()
    : "";
  return nonEmpty(serviceRoleKey) && bearer === serviceRoleKey;
}
