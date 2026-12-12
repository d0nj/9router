export const CHATGPT_SHARING_LIMIT_CODES = [
  "subscription_sharing_usage_limit_exceeded",
  "subscription_sharing_workplace_individual_usage_limit_exceeded",
];

export const CHATGPT_NON_RETRYABLE_CODES = [
  ...CHATGPT_SHARING_LIMIT_CODES,
  "subscription_sharing_user_not_eligible",
  "subscription_sharing_unsupported_capability",
  "subscription_sharing_route_not_supported",
  "subscription_sharing_invalid_user",
  "chatpass_v2_scope_not_authorized",
  "chatpass_v2_invalid_authorization_context",
];

export function containsNonRetryableSharingCode(text) {
  if (!text) return false;
  const value = typeof text === "string" ? text : String(text);
  return CHATGPT_NON_RETRYABLE_CODES.some((code) => value.includes(code));
}

function resolveProviderSpecificData(conn) {
  if (!conn || typeof conn !== "object") return {};
  if (conn.providerSpecificData && typeof conn.providerSpecificData === "object") return conn.providerSpecificData;
  return conn;
}

export function isChatGPTSharingConnection(conn) {
  const psd = resolveProviderSpecificData(conn);
  return psd.authMethod === "chatgpt-token-sharing" || Boolean(psd.clientId);
}

export function isLegacyCodexConnection(conn) {
  if (!conn || typeof conn !== "object") return false;
  return conn.provider === "codex" && !isChatGPTSharingConnection(conn);
}

export function isLegacyCodexModelAccessible(model, accessibleModelIds) {
  if (!model || !Array.isArray(accessibleModelIds) || !accessibleModelIds.length) return true;
  const normalized = String(model).replace(/\([^()]+\)\s*$/, "").trim();
  return accessibleModelIds.includes(normalized);
}

export function isReauthRequiredConnection(conn) {
  const psd = resolveProviderSpecificData(conn);
  return psd.reauthRequired === true;
}
