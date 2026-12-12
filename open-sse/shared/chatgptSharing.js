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
