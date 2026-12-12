import { PROVIDERS, PROVIDER_OAUTH } from "../config/providers.js";
import { getCodexUserAgent } from "../config/appConstants.js";
import { isChatGPTSharingConnection, isLegacyCodexModelAccessible } from "./chatgptSharing.js";

export const LEGACY_CODEX_CATALOG_TTL_MS = 10 * 60 * 1000;

const catalogCache = new Map();
const inflightCatalogs = new Map();

export function getCodexCliVersion() {
  return PROVIDERS["codex"]?.cliVersion || PROVIDERS["codex"]?.transport?.cliVersion || null;
}

export function getLegacyModelsUrl() {
  return PROVIDER_OAUTH["codex"]?.modelsUrl || "https://chatgpt.com/backend-api/codex/models";
}

export function getLegacyOriginator() {
  return PROVIDER_OAUTH["codex"]?.extraParams?.originator || "codex_cli_rs";
}

export function buildLegacyModelsUrl(cliVersion = getCodexCliVersion()) {
  const base = getLegacyModelsUrl();
  return cliVersion ? base + "?client_version=" + encodeURIComponent(cliVersion) : base;
}

export function getLegacyAccountId(conn) {
  const psd = conn?.providerSpecificData || {};
  return psd.workspaceId || psd.chatgptAccountId || psd.accountId || null;
}

export function parseLegacyCodexModels(data) {
  const list = Array.isArray(data) ? data : data?.models || [];
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const slug = typeof item?.slug === "string" ? item.slug.trim() : typeof item?.id === "string" ? item.id.trim() : "";
    if (!slug || seen.has(slug)) continue;
    seen.add(slug);
    out.push({
      id: slug,
      name: item.display_name || item.displayName || item.name || slug,
      visibility: typeof item.visibility === "string" ? item.visibility : "list",
      supportedInApi: item.supported_in_api !== false,
      ...(Number.isFinite(item.context_window) ? { contextLength: item.context_window } : {}),
    });
  }
  return out;
}

export function toLegacyCatalog(models) {
  const list = Array.isArray(models) ? models : [];
  return {
    models: list,
    pickerModels: list
      .filter((m) => m.visibility === "list" && m.supportedInApi !== false)
      .map((m) => ({
        id: m.id,
        name: m.name,
        upstreamModelId: m.id,
        ...(Number.isFinite(m.contextLength) ? { contextLength: m.contextLength } : {}),
      })),
    eligibleIds: new Set(list.filter((m) => m.supportedInApi !== false).map((m) => m.id)),
  };
}

export async function fetchLegacyCodexModels({ accessToken, accountId = null, fetchImpl, cliVersion = getCodexCliVersion() } = {}) {
  const doFetch = fetchImpl || fetch;
  const headers = {
    originator: getLegacyOriginator(),
    ...(cliVersion ? { "User-Agent": getCodexUserAgent(cliVersion) } : {}),
    Authorization: "Bearer " + accessToken,
    Accept: "application/json",
    ...(accountId ? { "ChatGPT-Account-ID": accountId } : {}),
  };
  const signal = typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
    ? AbortSignal.timeout(8000)
    : undefined;
  const response = await doFetch(buildLegacyModelsUrl(cliVersion), {
    method: "GET",
    headers,
    ...(signal ? { signal } : {}),
  });
  if (!response.ok) {
    const error = new Error("Codex legacy models request failed: " + response.status);
    error.status = response.status;
    throw error;
  }
  return parseLegacyCodexModels(await response.json());
}

function fingerprint(value) {
  const text = String(value || "");
  let hash = 5381;
  for (let i = 0; i < text.length; i++) hash = ((hash * 33) ^ text.charCodeAt(i)) >>> 0;
  return hash.toString(16);
}

export function legacyCatalogKey(conn) {
  return conn?.id || conn?.connectionId || "tok:" + fingerprint(conn?.accessToken || "");
}

export function getCachedLegacyCatalog(conn) {
  const cached = catalogCache.get(legacyCatalogKey(conn));
  if (!cached || cached.expiresAt <= Date.now()) return null;
  return cached.catalog;
}

export function primeLegacyCatalog(conn, models) {
  const catalog = toLegacyCatalog(models);
  catalogCache.set(legacyCatalogKey(conn), { catalog, expiresAt: Date.now() + LEGACY_CODEX_CATALOG_TTL_MS });
  return catalog;
}

export function clearLegacyCodexCatalogCache() {
  catalogCache.clear();
  inflightCatalogs.clear();
}

export async function resolveLegacyCatalog(conn, { fetchImpl, force = false } = {}) {
  if (!conn?.accessToken) return null;
  if (!force) {
    const cached = getCachedLegacyCatalog(conn);
    if (cached) return cached;
  }
  const key = legacyCatalogKey(conn);
  if (inflightCatalogs.has(key)) return inflightCatalogs.get(key);
  const pending = (async () => {
    try {
      const models = await fetchLegacyCodexModels({
        accessToken: conn.accessToken,
        accountId: getLegacyAccountId(conn),
        fetchImpl,
      });
      if (!models.length) return null;
      return primeLegacyCatalog(conn, models);
    } catch {
      return null;
    } finally {
      inflightCatalogs.delete(key);
    }
  })();
  inflightCatalogs.set(key, pending);
  return pending;
}

export function normalizeLegacyModelId(model) {
  return String(model || "").replace(/\([^()]+\)\s*$/, "").trim();
}

export async function isLegacyConnectionEligibleForModel(conn, model, staticIds, options = {}) {
  const normalized = normalizeLegacyModelId(model);
  if (!normalized) return true;
  const cached = getCachedLegacyCatalog(conn);
  if (cached) return cached.eligibleIds.has(normalized);
  if (isLegacyCodexModelAccessible(model, staticIds)) return true;
  const catalog = await resolveLegacyCatalog(conn, options);
  return catalog ? catalog.eligibleIds.has(normalized) : false;
}

export async function resolveLegacyEligibleConnectionIds(connections, model, staticIds, options = {}) {
  const eligible = new Set();
  for (const conn of connections || []) {
    if (!conn || isChatGPTSharingConnection(conn)) continue;
    if (await isLegacyConnectionEligibleForModel(conn, model, staticIds, options)) {
      eligible.add(conn.id || conn.connectionId);
    }
  }
  return eligible;
}
