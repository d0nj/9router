// Re-export from open-sse with local logger
import * as log from "../utils/logger.js";
import { getProviderConnectionById, updateProviderConnection } from "../../lib/localDb.js";
import {
  getProjectIdForConnection,
  invalidateProjectId,
  removeConnection,
} from "open-sse/services/projectId.js";
import {
  TOKEN_EXPIRY_BUFFER_MS as BUFFER_MS,
  refreshAccessToken as _refreshAccessToken,
  refreshClaudeOAuthToken as _refreshClaudeOAuthToken,
  refreshGoogleToken as _refreshGoogleToken,
  refreshCodexToken as _refreshCodexToken,
  refreshChatGPTToken as _refreshChatGPTToken,
  refreshIflowToken as _refreshIflowToken,
  refreshGitHubToken as _refreshGitHubToken,
  refreshCopilotToken as _refreshCopilotToken,
  getAccessToken as _getAccessToken,
  refreshTokenByProvider as _refreshTokenByProvider,
  formatProviderCredentials as _formatProviderCredentials,
  getAllAccessTokens as _getAllAccessTokens,
  refreshKiroToken as _refreshKiroToken,
  refreshNousToken as _refreshNousToken,
  isUnrecoverableRefreshError as _isUnrecoverableRefreshError,
  getRefreshLeadMs as _getRefreshLeadMs
} from "open-sse/services/tokenRefresh.js";
import {
  refreshProviderCredentials as _refreshProviderCredentials,
  shouldRefreshCredentials as _shouldRefreshCredentials,
} from "open-sse/services/oauthCredentialManager.js";
import { isReauthRequiredConnection } from "open-sse/shared/chatgptSharing.js";

export const TOKEN_EXPIRY_BUFFER_MS = BUFFER_MS;

// ─── Re-exports wrapped with local logger ─────────────────────────────────────

export const refreshAccessToken = (provider, refreshToken, credentials) =>
  _refreshAccessToken(provider, refreshToken, credentials, log);

export const refreshClaudeOAuthToken = (refreshToken) =>
  _refreshClaudeOAuthToken(refreshToken, log);

export const refreshGoogleToken = (refreshToken, clientId, clientSecret) =>
  _refreshGoogleToken(refreshToken, clientId, clientSecret, log);

export const refreshCodexToken = (refreshToken) =>
  _refreshCodexToken(refreshToken, log);

export const refreshChatGPTToken = (refreshToken, clientId) =>
  _refreshChatGPTToken(refreshToken, log, clientId);

export const refreshIflowToken = (refreshToken) =>
  _refreshIflowToken(refreshToken, log);

export const refreshGitHubToken = (refreshToken) =>
  _refreshGitHubToken(refreshToken, log);

export const refreshCopilotToken = (githubAccessToken) =>
  _refreshCopilotToken(githubAccessToken, log);

export const refreshKiroToken = (refreshToken, providerSpecificData) =>
  _refreshKiroToken(refreshToken, providerSpecificData, log);

export const refreshNousToken = (refreshToken) =>
  _refreshNousToken(refreshToken, log);

export const getAccessToken = (provider, credentials) =>
  _getAccessToken(provider, credentials, log);

export const refreshTokenByProvider = (provider, credentials) =>
  _refreshTokenByProvider(provider, credentials, log);

export const formatProviderCredentials = (provider, credentials) =>
  _formatProviderCredentials(provider, credentials, log);

export const getAllAccessTokens = (userInfo) =>
  _getAllAccessTokens(userInfo, log);

export const shouldRefreshCredentials = (provider, credentials) =>
  _shouldRefreshCredentials(provider, credentials);

// ─── Lifecycle hook ───────────────────────────────────────────────────────────

/**
 * Call this when a connection is fully closed / removed.
 * Aborts any in-flight projectId fetch and evicts its cache entry,
 * preventing the module-level Maps from accumulating stale entries.
 *
 * @param {string} connectionId
 */
export function releaseConnection(connectionId) {
  if (!connectionId) return;
  removeConnection(connectionId);
  log.debug("TOKEN_REFRESH", "Released connection resources", { connectionId });
}

// ─── Internal helpers ─────────────────────────────────────────────────────────

/**
 * Compute an ISO expiry timestamp from a relative expiresIn (seconds).
 * @param {number} expiresIn
 * @returns {string}
 */
function toExpiresAt(expiresIn) {
  return new Date(Date.now() + expiresIn * 1000).toISOString();
}

function normalizeExpiresAt(expiresAt) {
  if (!expiresAt) return null;
  const date = new Date(expiresAt);
  if (!Number.isFinite(date.getTime())) return null;
  return date.toISOString();
}

/**
 * Providers that carry a real Google project ID.
 * @param {string} provider
 * @returns {boolean}
 */
function needsProjectId(provider) {
  return provider === "antigravity" || provider === "gemini-cli";
}

/**
 * Non-blocking: fetch the project ID for a connection after a token refresh and
 * persist it to localDb.  Invalidates the stale cached value first so the fetch
 * always retrieves a fresh one.
 *
 * @param {string} provider
 * @param {string} connectionId
 * @param {string} accessToken
 */
function _refreshProjectId(provider, connectionId, accessToken) {
  if (!needsProjectId(provider) || !connectionId || !accessToken) return;

  // Invalidate the stale cached entry so getProjectIdForConnection does a real fetch
  invalidateProjectId(connectionId);

  // Lazy resolution: Do not eagerly trigger onboardUser during background token refresh.
  // Eagerly fetching projectId across multiple accounts simultaneously triggers Google Cloud anti-abuse / rate limits.
  // Runtime handlers (e.g. chat handler) will lazily call getProjectIdForConnection() on demand.
  if (process.env.EAGER_PROJECT_ID_REFRESH === "true") {
    getProjectIdForConnection(connectionId, accessToken, provider)
      .then((projectId) => {
        if (!projectId) return;
        updateProviderCredentials(connectionId, { projectId }).catch((err) => {
          log.debug("TOKEN_REFRESH", "Failed to persist refreshed projectId", {
            connectionId,
            error: err?.message ?? err,
          });
        });
      })
      .catch((err) => {
        log.debug("TOKEN_REFRESH", "Failed to fetch projectId after token refresh", {
          connectionId,
          error: err?.message ?? err,
        });
      });
  }
}

// ─── Local-specific: persist credentials to localDb ──────────────────────────

/**
 * Persist updated credentials for a connection to localDb.
 * Only fields that are present in `newCredentials` are written.
 *
 * @param {string} connectionId
 * @param {object} newCredentials
 * @returns {Promise<boolean>}
 */
export async function updateProviderCredentials(connectionId, newCredentials) {
  try {
    const updates = {};

    if (newCredentials.accessToken)         updates.accessToken  = newCredentials.accessToken;
    if (newCredentials.refreshToken)        updates.refreshToken = newCredentials.refreshToken;
    if (newCredentials.apiKey)              updates.apiKey       = newCredentials.apiKey;
    if (newCredentials.idToken)             updates.idToken = newCredentials.idToken;
    if (newCredentials.lastRefreshAt)       updates.lastRefreshAt = newCredentials.lastRefreshAt;
    if (newCredentials.expectedLastRefreshAt !== undefined) updates.expectedLastRefreshAt = newCredentials.expectedLastRefreshAt;
    if (newCredentials.expiresAt)           updates.expiresAt = newCredentials.expiresAt;
    if (newCredentials.expiresIn) {
      updates.expiresAt = toExpiresAt(newCredentials.expiresIn);
      updates.expiresIn = newCredentials.expiresIn;
    } else if (newCredentials.expiresAt) {
      const expiresAt = normalizeExpiresAt(newCredentials.expiresAt);
      if (expiresAt) {
        updates.expiresAt = expiresAt;
        updates.expiresIn = Math.max(1, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000));
      }
    }
    if (newCredentials.providerSpecificData) {
      const mergedSpecificData = {
        ...(newCredentials.existingProviderSpecificData || {}),
        ...newCredentials.providerSpecificData,
      };
      for (const key of Object.keys(mergedSpecificData)) {
        if (mergedSpecificData[key] === undefined) delete mergedSpecificData[key];
      }
      updates.providerSpecificData = mergedSpecificData;
    }
    if (newCredentials.copilotToken || newCredentials.copilotTokenExpiresAt) {
      updates.providerSpecificData = {
        ...(updates.providerSpecificData || newCredentials.existingProviderSpecificData || {}),
        ...(newCredentials.copilotToken ? { copilotToken: newCredentials.copilotToken } : {}),
        ...(newCredentials.copilotTokenExpiresAt ? { copilotTokenExpiresAt: newCredentials.copilotTokenExpiresAt } : {}),
      };
    }
    if (newCredentials.projectId)            updates.projectId = newCredentials.projectId;

    const result = await updateProviderConnection(connectionId, updates);
    log.info("TOKEN_REFRESH", "Credentials updated in localDb", {
      connectionId,
      success: !!result
    });
    return !!result;
  } catch (error) {
    log.error("TOKEN_REFRESH", "Error updating credentials in localDb", {
      connectionId,
      error: error.message,
    });
    return false;
  }
}


function toEpochMs(value) {
  const ms = Date.parse(value || "");
  return Number.isFinite(ms) ? ms : null;
}

const GUARDED_PROVIDERS = new Set(["codex", "chatgpt"]);
const GUARDED_PROVIDER_LABELS = { codex: "Codex", chatgpt: "ChatGPT" };

function providerRowToCredentials(row, snapshot, preferSnapshot = false, provider = "codex") {
  const rowPsd = row?.providerSpecificData || {};
  const snapshotPsd = snapshot?.providerSpecificData || {};
  const pick = (snapshotValue, rowValue) => (preferSnapshot ? snapshotValue || rowValue : rowValue || snapshotValue);
  return {
    ...(snapshot || {}),
    connectionId: row?.id || snapshot?.connectionId || snapshot?.id,
    id: row?.id || snapshot?.id || snapshot?.connectionId,
    provider,
    accessToken: pick(snapshot?.accessToken, row?.accessToken),
    refreshToken: pick(snapshot?.refreshToken, row?.refreshToken),
    expiresAt: pick(snapshot?.expiresAt, row?.expiresAt || row?.tokenExpiresAt),
    expiresIn: snapshot?.expiresIn ?? row?.expiresIn,
    lastRefreshAt: pick(snapshot?.lastRefreshAt, row?.lastRefreshAt),
    providerSpecificData: preferSnapshot ? { ...rowPsd, ...snapshotPsd } : { ...snapshotPsd, ...rowPsd },
  };
}

async function markCodexReauthRequired(connectionId, latestCredentials, expectedLastRefreshAt) {
  const persisted = await updateProviderCredentials(connectionId, {
    providerSpecificData: { reauthRequired: true },
    existingProviderSpecificData: latestCredentials?.providerSpecificData || {},
    expectedLastRefreshAt: expectedLastRefreshAt !== undefined ? expectedLastRefreshAt : (latestCredentials?.lastRefreshAt ?? null),
  });
  return !!persisted;
}

function sameRefreshGeneration(a, b) {
  return toEpochMs(a ?? null) === toEpochMs(b ?? null);
}

async function rereadProviderCredentials(connectionId, provider = "codex") {
  const row = await getProviderConnectionById(connectionId).catch(() => null);
  return row ? providerRowToCredentials(row, null, false, provider) : null;
}

async function adoptProviderGenerationChange(connectionId, expectedLastRefreshAt, provider = "codex") {
  const credentials = await rereadProviderCredentials(connectionId, provider);
  if (!credentials || sameRefreshGeneration(credentials.lastRefreshAt, expectedLastRefreshAt ?? null)) return null;
  return credentials;
}

function providerAdoptionResult(credentials, permanentError, permanentCode, provider = "codex") {
  const providerLabel = GUARDED_PROVIDER_LABELS[provider] || provider;
  if (isReauthRequiredConnection(credentials)) {
    return {
      success: false,
      persisted: true,
      permanent: true,
      adopted: true,
      error: permanentError || `${providerLabel} connection requires re-authentication`,
      code: permanentCode || "reauth_required",
      credentials,
    };
  }
  return { success: true, persisted: true, permanent: false, adopted: true, credentials };
}

async function persistProviderCredentialsGuarded(connectionId, refreshedCredentials, snapshotCredentials = null, options = {}) {
  const provider = options?.provider || "codex";
  const providerLabel = GUARDED_PROVIDER_LABELS[provider] || provider;
  options = options || {};
  const id = typeof connectionId === "string"
    ? connectionId
    : connectionId?.connectionId || connectionId?.id || refreshedCredentials?.connectionId || null;
  if (!id) {
    return { success: false, persisted: false, permanent: false, error: "missing_connection_id", code: "missing_connection_id", credentials: null };
  }
  const latestRow = await getProviderConnectionById(id).catch(() => null);
  if (!latestRow) {
    return { success: false, persisted: false, permanent: false, error: "connection_not_found", code: "connection_not_found", credentials: null };
  }
  const latest = providerRowToCredentials(latestRow, null, false, provider);
  const hasExpectedGeneration = !!options && Object.prototype.hasOwnProperty.call(options, "expectedLastRefreshAt");
  const snapshotLooksMutated = !!snapshotCredentials && !!refreshedCredentials?.accessToken && !!refreshedCredentials?.refreshToken
    && snapshotCredentials.accessToken === refreshedCredentials.accessToken
    && snapshotCredentials.refreshToken === refreshedCredentials.refreshToken
    && !!snapshotCredentials.lastRefreshAt
    && snapshotCredentials.lastRefreshAt === refreshedCredentials.lastRefreshAt;
  const snapshotGeneration = !snapshotLooksMutated && typeof snapshotCredentials?.lastRefreshAt === "string" && snapshotCredentials.lastRefreshAt
    ? snapshotCredentials.lastRefreshAt
    : undefined;
  const expectedGeneration = hasExpectedGeneration
    ? (options.expectedLastRefreshAt ?? null)
    : (snapshotGeneration !== undefined ? snapshotGeneration : (latest.lastRefreshAt ?? null));
  const hasCapturedGeneration = hasExpectedGeneration || snapshotGeneration !== undefined;
  if (hasCapturedGeneration && !sameRefreshGeneration(latest.lastRefreshAt, expectedGeneration)) {
    return providerAdoptionResult(latest, refreshedCredentials?.error, refreshedCredentials?.code, provider);
  }
  if (_isUnrecoverableRefreshError(refreshedCredentials) || refreshedCredentials?.providerSpecificData?.reauthRequired === true) {
    const persisted = await markCodexReauthRequired(id, latest, expectedGeneration);
    if (!persisted) {
      const adoptedCredentials = await adoptProviderGenerationChange(id, expectedGeneration, provider);
      if (adoptedCredentials) return providerAdoptionResult(adoptedCredentials, refreshedCredentials?.error, refreshedCredentials?.code, provider);
    }
    return {
      success: false,
      persisted,
      permanent: true,
      error: refreshedCredentials?.error || `${providerLabel} connection requires re-authentication`,
      code: refreshedCredentials?.code || "reauth_required",
      credentials: { ...latest, reauthRequired: true, providerSpecificData: { ...latest.providerSpecificData, reauthRequired: true } },
    };
  }
  if (!refreshedCredentials?.accessToken) {
    return { success: false, persisted: false, permanent: false, error: "refresh_failed", code: null, credentials: latest };
  }
  const refreshedLastMs = toEpochMs(refreshedCredentials.lastRefreshAt);
  const latestMs = toEpochMs(latest.lastRefreshAt);
  const snapshotMs = toEpochMs(snapshotCredentials?.lastRefreshAt);
  const dbAdoptable = !!latest.refreshToken
    && latest.refreshToken !== refreshedCredentials.refreshToken
    && ((latestMs !== null && refreshedLastMs !== null && latestMs > refreshedLastMs)
      || (latestMs !== null && snapshotMs !== null && latestMs > snapshotMs && refreshedLastMs === null));
  if (dbAdoptable) {
    return { success: true, persisted: true, permanent: false, adopted: true, credentials: latest };
  }
  const scopes = Array.isArray(refreshedCredentials.scopes)
    ? refreshedCredentials.scopes
    : refreshedCredentials.providerSpecificData?.scopes;
  const nextPsd = { ...(refreshedCredentials.providerSpecificData || {}) };
  if (provider === "chatgpt" && scopes !== undefined) nextPsd.scopes = scopes;
  nextPsd.reauthRequired = undefined;
  const payload = {
    accessToken: refreshedCredentials.accessToken,
    refreshToken: refreshedCredentials.refreshToken || latest.refreshToken,
    expiresIn: refreshedCredentials.expiresIn,
    expiresAt: refreshedCredentials.expiresAt,
    lastRefreshAt: refreshedCredentials.lastRefreshAt || new Date().toISOString(),
    ...(provider !== "chatgpt" && refreshedCredentials.idToken ? { idToken: refreshedCredentials.idToken } : {}),
    providerSpecificData: nextPsd,
    existingProviderSpecificData: latest.providerSpecificData,
    expectedLastRefreshAt: expectedGeneration,
  };
  const persisted = await updateProviderCredentials(id, payload);
  const credentials = {
    ...latest,
    accessToken: payload.accessToken || latest.accessToken,
    refreshToken: payload.refreshToken,
    expiresIn: refreshedCredentials.expiresIn ?? latest.expiresIn,
    expiresAt: refreshedCredentials.expiresIn
      ? toExpiresAt(refreshedCredentials.expiresIn)
      : normalizeExpiresAt(refreshedCredentials.expiresAt) || latest.expiresAt,
    lastRefreshAt: payload.lastRefreshAt,
    providerSpecificData: { ...latest.providerSpecificData, ...nextPsd },
    ...(payload.idToken ? { idToken: payload.idToken } : {}),
  };
  delete credentials.providerSpecificData.reauthRequired;
  if (!persisted) {
    const reread = await rereadProviderCredentials(id, provider);
    if (reread) {
      const rereadMs = toEpochMs(reread.lastRefreshAt);
      const generationChanged = !sameRefreshGeneration(reread.lastRefreshAt, expectedGeneration);
      const newerThanRefreshed = rereadMs !== null
        && (refreshedLastMs === null || rereadMs > refreshedLastMs);
      if ((generationChanged || newerThanRefreshed)
        && reread.refreshToken
        && reread.refreshToken !== payload.refreshToken) {
        return providerAdoptionResult(reread, null, null, provider);
      }
    }
    return { success: false, persisted: false, permanent: false, error: "persist_failed", code: "persist_failed", credentials };
  }
  return { success: true, persisted: true, permanent: false, adopted: false, credentials };
}

export async function persistCodexCredentials(connectionId, refreshedCredentials, snapshotCredentials = null, options = {}) {
  return persistProviderCredentialsGuarded(connectionId, refreshedCredentials, snapshotCredentials, { ...(options || {}), provider: "codex" });
}

export async function persistChatGPTCredentials(connectionId, refreshedCredentials, snapshotCredentials = null, options = {}) {
  return persistProviderCredentialsGuarded(connectionId, refreshedCredentials, snapshotCredentials, { ...(options || {}), provider: "chatgpt" });
}

async function refreshProviderAndPersist(provider, connectionIdOrConn) {
  const providerLabel = GUARDED_PROVIDER_LABELS[provider] || provider;
  const snapshot = connectionIdOrConn && typeof connectionIdOrConn === "object" ? connectionIdOrConn : null;
  const connectionId = typeof connectionIdOrConn === "string"
    ? connectionIdOrConn
    : snapshot?.connectionId || snapshot?.id || null;
  if (!connectionId) {
    return { success: false, persisted: false, permanent: false, error: "missing_connection_id", code: "missing_connection_id", credentials: null };
  }
  const latestRow = await getProviderConnectionById(connectionId).catch(() => null);
  if (!latestRow) {
    return { success: false, persisted: false, permanent: false, error: "connection_not_found", code: "connection_not_found", credentials: null };
  }
  const latest = providerRowToCredentials(latestRow, null, false, provider);
  const latestMs = toEpochMs(latest.lastRefreshAt);
  const snapshotMs = snapshot ? toEpochMs(snapshot.lastRefreshAt) : null;
  const dbNewer = latestMs !== null && (snapshotMs === null || latestMs > snapshotMs);
  const adopted = dbNewer && !!snapshot;
  const base = dbNewer || !snapshot ? latest : providerRowToCredentials(latestRow, snapshot, true, provider);
  const expectedGeneration = latest.lastRefreshAt ?? null;
  if (isReauthRequiredConnection(latestRow)) {
    return { success: false, persisted: false, permanent: true, error: `${providerLabel} connection requires re-authentication`, code: "reauth_required", credentials: latest };
  }
  if (!base.refreshToken) {
    const persisted = await markCodexReauthRequired(connectionId, latest, expectedGeneration);
    if (!persisted) {
      const adoptedCredentials = await adoptProviderGenerationChange(connectionId, expectedGeneration, provider);
      if (adoptedCredentials) return providerAdoptionResult(adoptedCredentials, `${providerLabel} connection requires re-authentication`, "missing_refresh_token", provider);
    }
    return { success: false, persisted, permanent: true, error: `${providerLabel} connection requires re-authentication`, code: "missing_refresh_token", credentials: latest };
  }
  const refreshed = await _refreshProviderCredentials(provider, base, log);
  if (_isUnrecoverableRefreshError(refreshed)) {
    const result = await persistProviderCredentialsGuarded(connectionId, refreshed, base, { expectedLastRefreshAt: expectedGeneration, provider });
    return { ...result, adopted: result.adopted ?? adopted };
  }
  if (!refreshed?.accessToken) {
    return { success: false, persisted: false, permanent: false, error: "refresh_failed", code: null, credentials: base };
  }
  const result = await persistProviderCredentialsGuarded(connectionId, refreshed, base, { expectedLastRefreshAt: expectedGeneration, provider });
  return { ...result, adopted: result.adopted ?? adopted };
}

export async function refreshCodexAndPersist(connectionIdOrConn) {
  return refreshProviderAndPersist("codex", connectionIdOrConn);
}

export async function refreshChatGPTAndPersist(connectionIdOrConn) {
  return refreshProviderAndPersist("chatgpt", connectionIdOrConn);
}

// ─── Local-specific: proactive token refresh ─────────────────────────────────

/**
 * Check whether the provider token (and, for GitHub, the Copilot token) is
 * about to expire and refresh it proactively.
 *
 * @param {string} provider
 * @param {object} credentials
 * @param {{ force?: boolean }} [options]  force=true skips the on-request lead check
 *   (used by background scheduler which applies a larger lead). Request path omits this.
 * @returns {Promise<object>} updated credentials object
 */
export async function checkAndRefreshToken(provider, credentials, options = {}) {
  let creds = { ...credentials };
  if (!creds.connectionId && creds.id) {
    creds.connectionId = creds.id;
  }

  // Adopt latest DB tokens: OpenAI rotates the refresh token on every refresh, and
  // refreshing with a stale snapshot (reuse) revokes the whole session → account logout.
  if (creds.connectionId) {
    const latest = await getProviderConnectionById(creds.connectionId).catch(() => null);
    const latestRefreshMs = Date.parse(latest?.lastRefreshAt || "");
    const credsRefreshMs = Date.parse(creds.lastRefreshAt || "");
    const dbIsNewer = Number.isFinite(latestRefreshMs)
      && (!Number.isFinite(credsRefreshMs) || latestRefreshMs > credsRefreshMs);
    if (dbIsNewer && latest.refreshToken && latest.refreshToken !== creds.refreshToken) {
      creds = {
        ...creds,
        refreshToken: latest.refreshToken,
        accessToken: latest.accessToken || creds.accessToken,
        expiresAt: latest.expiresAt || latest.tokenExpiresAt || creds.expiresAt,
        lastRefreshAt: latest.lastRefreshAt || creds.lastRefreshAt,
      };
    }
  }

  const force = options?.force === true;

  if (GUARDED_PROVIDERS.has(provider) && creds.connectionId && (force || _shouldRefreshCredentials(provider, creds))) {
    const result = await refreshProviderAndPersist(provider, creds);
    if (result.success && result.credentials) {
      return {
        ...creds,
        ...result.credentials,
        providerSpecificData: { ...(creds.providerSpecificData || {}), ...(result.credentials.providerSpecificData || {}) },
      };
    }
    if (result.permanent) {
      return {
        ...creds,
        reauthRequired: true,
        refreshError: { error: result.error, code: result.code },
        providerSpecificData: { ...(creds.providerSpecificData || {}), reauthRequired: true },
      };
    }
    return creds;
  }

  // ── 1. Regular access-token expiry ────────────────────────────────────────
  if (force || _shouldRefreshCredentials(provider, creds)) {
    const expiresAt = creds.expiresAt ? new Date(creds.expiresAt).getTime() : null;
    const remaining = expiresAt ? expiresAt - Date.now() : null;
    const refreshLead = _getRefreshLeadMs(provider);

    log.info("TOKEN_REFRESH", "Refreshing provider credentials proactively", {
      provider,
      expiresIn: remaining === null ? null : Math.round(remaining / 1000),
      refreshLeadMs: refreshLead,
      lastRefreshAt: creds.lastRefreshAt || null,
    });

    const newCreds = await _refreshProviderCredentials(provider, creds, log);
    if (_isUnrecoverableRefreshError(newCreds)) {
      if (GUARDED_PROVIDERS.has(provider)) {
        if (creds.connectionId) {
          await updateProviderCredentials(creds.connectionId, {
            providerSpecificData: { reauthRequired: true },
            existingProviderSpecificData: creds.providerSpecificData,
          }).catch(() => {});
        }
        creds = {
          ...creds,
          reauthRequired: true,
          refreshError: newCreds,
          providerSpecificData: { ...(creds.providerSpecificData || {}), reauthRequired: true },
        };
        return creds;
      }
    }
    if (newCreds?.accessToken || newCreds?.apiKey || newCreds?.copilotToken) {
      const mergedCreds = {
        ...newCreds,
        existingProviderSpecificData: creds.providerSpecificData,
      };

      // Persist to DB (non-blocking path continues below)
      await updateProviderCredentials(creds.connectionId, mergedCreds);

      creds = {
        ...creds,
        ...newCreds,
        expiresAt: newCreds.expiresIn
          ? toExpiresAt(newCreds.expiresIn)
          : normalizeExpiresAt(newCreds.expiresAt) || newCreds.expiresAt || creds.expiresAt,
        providerSpecificData: newCreds.providerSpecificData
          ? { ...creds.providerSpecificData, ...newCreds.providerSpecificData }
          : creds.providerSpecificData,
      };

      if (GUARDED_PROVIDERS.has(provider)) {
        delete creds.reauthRequired;
        if (creds.providerSpecificData) delete creds.providerSpecificData.reauthRequired;
      }

      // Non-blocking: refresh projectId with the new access token
      _refreshProjectId(provider, creds.connectionId, creds.accessToken);
    }
  }

  // ── 2. GitHub Copilot token expiry ────────────────────────────────────────
  if (provider === "github") {
    const copilotToken = creds.providerSpecificData?.copilotToken;
    const copilotExpiresAt = creds.providerSpecificData?.copilotTokenExpiresAt
      ? creds.providerSpecificData.copilotTokenExpiresAt * 1000
      : 0;
    const now              = Date.now();
    const remaining        = copilotExpiresAt - now;

    if (!copilotToken || remaining < TOKEN_EXPIRY_BUFFER_MS) {
      log.info("TOKEN_REFRESH", "Copilot token expiring soon or missing, refreshing proactively", {
        provider,
        expiresIn: copilotToken ? Math.round(remaining / 1000) : "missing",
      });

      const copilotTokenResult = await refreshCopilotToken(creds.accessToken);
      if (copilotTokenResult) {
        const updatedSpecific = {
          ...creds.providerSpecificData,
          copilotToken:          copilotTokenResult.token,
          copilotTokenExpiresAt: copilotTokenResult.expiresAt,
        };

        await updateProviderCredentials(creds.connectionId, {
          providerSpecificData: updatedSpecific,
        });

        creds.providerSpecificData = updatedSpecific;
        creds.copilotToken = copilotTokenResult.token;
      }
    }
  }

  return creds;
}

// ─── Local-specific: combined GitHub + Copilot refresh ───────────────────────

/**
 * Refresh the GitHub OAuth token and immediately exchange it for a fresh
 * Copilot token.
 *
 * @param {object} credentials  – must contain `refreshToken`
 * @returns {Promise<object|null>} merged credentials or the raw GitHub credentials on Copilot failure
 */
export async function refreshGitHubAndCopilotTokens(credentials) {
  const newGitHubCreds = await refreshGitHubToken(credentials.refreshToken);
  if (!newGitHubCreds?.accessToken) return newGitHubCreds;

  const copilotToken = await refreshCopilotToken(newGitHubCreds.accessToken);
  if (!copilotToken) return newGitHubCreds;

  return {
    ...newGitHubCreds,
    providerSpecificData: {
      copilotToken:          copilotToken.token,
      copilotTokenExpiresAt: copilotToken.expiresAt,
    },
  };
}
