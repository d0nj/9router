import { CODEX_CONFIG } from "../constants/oauth.js";
import { extractCodexAccountInfo, extractEmailFromAccessToken } from "../providerHelpers.js";
import { CODEX_ORIGINATOR, getCodexUserAgent } from "open-sse/config/appConstants.js";
import { isCodexAttemptActive } from "../utils/codexAttempts.js";

export const CODEX_LOGIN_CONFIG = CODEX_CONFIG?.clientId ? CODEX_CONFIG : {
  clientId: "app_EMoamEEZ73f0CkXaXp7hrann",
  authorizeUrl: "https://auth.openai.com/oauth/authorize",
  tokenUrl: "https://auth.openai.com/oauth/token",
  scope: "openid profile email offline_access api.connectors.read api.connectors.invoke",
  codeChallengeMethod: "S256",
  callbackPath: "/auth/callback",
  responsesUrl: "https://chatgpt.com/backend-api/codex/responses",
  extraParams: {
    id_token_add_organizations: "true",
    codex_cli_simplified_flow: "true",
    originator: "codex_cli_rs",
  },
};

function buildAuthUrl(config, redirectUri, state, codeChallenge) {
  const cfg = config?.clientId ? config : CODEX_LOGIN_CONFIG;
  const params = {
    response_type: "code",
    client_id: cfg.clientId,
    redirect_uri: redirectUri,
    scope: cfg.scope,
    code_challenge: codeChallenge,
    code_challenge_method: cfg.codeChallengeMethod,
    ...(cfg.extraParams || {}),
    state: state,
  };
  const queryString = Object.entries(params)
    .map(([key, value]) => key + "=" + encodeURIComponent(value))
    .join("&");
  return cfg.authorizeUrl + "?" + queryString;
}

async function exchangeToken(config, code, redirectUri, codeVerifier) {
  const cfg = config?.clientId ? config : CODEX_LOGIN_CONFIG;
  const response = await fetch(cfg.tokenUrl, {
    method: "POST",
    headers: {
      originator: CODEX_ORIGINATOR,
      "User-Agent": getCodexUserAgent(),
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: cfg.clientId,
      code: code,
      redirect_uri: redirectUri,
      code_verifier: codeVerifier,
    }),
  });
  if (!response.ok) {
    const error = await response.text();
    throw new Error("Token exchange failed: " + error);
  }
  return await response.json();
}

function mapTokens(tokens) {
  const info = extractCodexAccountInfo(tokens.id_token);
  const mapped = {
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token,
    idToken: tokens.id_token,
    expiresIn: tokens.expires_in,
    lastRefreshAt: new Date().toISOString(),
  };
  const email = info.email || extractEmailFromAccessToken(tokens.access_token);
  if (email) mapped.email = email;
  const providerSpecificData = { authMethod: "codex-legacy" };
  if (info.chatgptAccountId) {
    providerSpecificData.chatgptAccountId = info.chatgptAccountId;
    providerSpecificData.workspaceId = info.chatgptAccountId;
  }
  if (info.chatgptPlanType) providerSpecificData.chatgptPlanType = info.chatgptPlanType;
  mapped.providerSpecificData = providerSpecificData;
  return mapped;
}

async function persistConnection(mapped, connectionId) {
  const { createProviderConnection, getProviderConnectionById, updateProviderConnection } = await import("@/models");
  const expiresAt = mapped.expiresIn ? new Date(Date.now() + mapped.expiresIn * 1000).toISOString() : null;
  if (connectionId) {
    const existing = await getProviderConnectionById(String(connectionId));
    if (!existing || existing.provider !== "codex") {
      const err = new Error("Connection to reconnect not found for this provider");
      err.code = "RECONNECT_NOT_FOUND";
      throw err;
    }
    const existingPsd = existing.providerSpecificData || {};
    if (existingPsd.clientId || existingPsd.authMethod === "chatgpt-token-sharing") {
      throw new Error("Codex connection requires re-authentication");
    }
    const providerSpecificData = { ...existingPsd, ...mapped.providerSpecificData };
    delete providerSpecificData.clientId;
    delete providerSpecificData.scopes;
    delete providerSpecificData.reauthRequired;
    const { providerSpecificData: _psd, email, ...tokenFields } = mapped;
    return updateProviderConnection(existing.id, {
      ...tokenFields,
      ...(email ? { email } : {}),
      expiresAt,
      providerSpecificData,
      testStatus: "active",
    });
  }
  return createProviderConnection({
    provider: "codex",
    authType: "oauth",
    ...mapped,
    expiresAt,
    testStatus: "active",
  });
}

export async function completeCodexSignIn({ code, attempt, fetchImpl } = {}) {
  if (!attempt) throw new Error("Codex sign-in attempt not found; restart the sign-in");
  let tokens;
  if (fetchImpl) {
    const response = await fetchImpl(CODEX_LOGIN_CONFIG.tokenUrl, {
      method: "POST",
      headers: {
        originator: CODEX_ORIGINATOR,
        "User-Agent": getCodexUserAgent(),
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: new URLSearchParams({ grant_type: "authorization_code", client_id: CODEX_LOGIN_CONFIG.clientId, code, redirect_uri: attempt.redirectUri, code_verifier: attempt.codeVerifier }),
    });
    if (!response.ok) throw new Error("Token exchange failed: " + (await response.text()));
    tokens = await response.json();
  } else {
    tokens = await exchangeToken(CODEX_LOGIN_CONFIG, code, attempt.redirectUri, attempt.codeVerifier);
  }
  const mapped = mapTokens(tokens);
  if (attempt.state && !isCodexAttemptActive(attempt.state)) {
    throw new Error("Codex sign-in attempt expired or cancelled; restart the sign-in");
  }
  const connection = await persistConnection(mapped, attempt.connectionId);
  return { connection, email: mapped.email };
}

const codex = {
  config: CODEX_LOGIN_CONFIG,
  flowType: "authorization_code_pkce",
  callbackPath: CODEX_LOGIN_CONFIG.callbackPath || "/auth/callback",
  buildAuthUrl,
  exchangeToken,
  mapTokens,
};

export default codex;
