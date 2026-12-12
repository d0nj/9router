import { createLocalJWKSet, createRemoteJWKSet, jwtVerify } from "jose";
import pkg from "../../../../package.json" with { type: "json" };
import { CODEX_CONFIG } from "../constants/oauth.js";
import { extractCodexAccountInfo, extractEmailFromAccessToken } from "../providerHelpers.js";
import { isChatGPTAttemptActive } from "../utils/chatgptAttempts.js";

export const CHATGPT_TOKEN_SHARING_SCOPE = CODEX_CONFIG.tokenSharingScope || "chatgpt.tokens.use.direct";
export const CHATGPT_USER_AGENT = "9router/" + (pkg.version || "0.0.0");

function parseScopes(scope) {
  if (Array.isArray(scope)) return scope.filter(Boolean);
  if (typeof scope === "string") return scope.split(/\s+/).filter(Boolean);
  return [];
}

export function assertTokenSharingScope(tokens) {
  const scopes = parseScopes(tokens?.scope);
  if (!scopes.includes(CHATGPT_TOKEN_SHARING_SCOPE)) {
    throw new Error("ChatGPT sign-in finished without token sharing. Sign in again and allow token sharing, or connect OpenAI with an API key.");
  }
  return scopes;
}

export function resolveIssuedClientId(savedClientId, callbackClientId) {
  if (savedClientId && callbackClientId && callbackClientId !== savedClientId) {
    throw new Error("ChatGPT returned a different client than this connection. Connect again.");
  }
  const clientId = savedClientId || callbackClientId;
  if (!clientId) {
    throw new Error("ChatGPT sign-in did not return a client ID. Connect again.");
  }
  return clientId;
}

export async function verifyChatGPTIdToken(idToken, clientId, nonce, jwks) {
  if (!idToken) {
    throw new Error("ChatGPT sign-in did not return an ID token.");
  }
  try {
    let resolver;
    if (!jwks) {
      resolver = createRemoteJWKSet(new URL("https://auth.openai.com/.well-known/jwks.json"));
    } else if (typeof jwks === "function") {
      resolver = jwks;
    } else if (jwks && Array.isArray(jwks.keys)) {
      resolver = createLocalJWKSet(jwks);
    } else {
      resolver = jwks;
    }
    const { payload } = await jwtVerify(idToken, resolver, {
      issuer: "https://auth.openai.com",
      audience: clientId,
      algorithms: ["RS256"],
      requiredClaims: ["exp", "nonce", "sub"],
    });
    if (typeof payload.sub !== "string" || !payload.sub.trim()) throw new Error("ID token subject is missing");
    if (payload.nonce !== nonce) throw new Error("ID token nonce does not match this sign-in attempt");
    return typeof payload.email === "string" && payload.email ? payload.email : undefined;
  } catch (cause) {
    throw new Error("ChatGPT sign-in returned an invalid ID token.", { cause });
  }
}

function buildAuthUrl(config, redirectUri, state, codeChallenge, extra = {}) {
  const savedClientId = extra.savedClientId || extra.clientID || null;
  const params = new URLSearchParams({
    client_id: savedClientId || config.clientId || "dynamic_agent_client",
  });
  if (!savedClientId) params.set("agent_name_hint", config.agentNameHint || "9Router");
  if (extra.hostId) params.set("ext_agent_host_id", extra.hostId);
  if (extra.email) params.set("login_hint", extra.email);
  params.set("response_type", "code");
  params.set("redirect_uri", redirectUri);
  params.set("scope", config.scope);
  params.set("resource", config.resource || "https://api.openai.com/v1");
  params.set("state", state);
  if (extra.nonce) params.set("nonce", extra.nonce);
  params.set("code_challenge_method", config.codeChallengeMethod || "S256");
  if (codeChallenge) params.set("code_challenge", codeChallenge);
  return config.authorizeUrl + "?" + params.toString();
}

async function exchangeToken(config, code, redirectUri, codeVerifier, clientId) {
  const resolvedClientId = typeof clientId === "string" ? clientId : clientId?.clientId || config.clientId;
  const response = await fetch(config.tokenUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
      "User-Agent": CHATGPT_USER_AGENT,
    },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: resolvedClientId,
      code: code,
      redirect_uri: redirectUri,
      code_verifier: codeVerifier,
      resource: config.resource || "https://api.openai.com/v1",
    }),
  });
  if (!response.ok) {
    const error = await response.text();
    throw new Error("Token exchange failed: " + error);
  }
  return await response.json();
}

function mapTokens(tokens, clientIdOrMeta, verifiedEmail) {
  const meta = clientIdOrMeta && typeof clientIdOrMeta === "object" ? clientIdOrMeta : {};
  const clientId = typeof clientIdOrMeta === "string" ? clientIdOrMeta : meta.clientId || meta.clientID;
  const email = meta.email || verifiedEmail || undefined;
  const scopes = parseScopes(tokens.scope).length ? parseScopes(tokens.scope) : parseScopes(meta.scopes);
  const mapped = {
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token,
    expiresIn: tokens.expires_in ?? 3600,
    lastRefreshAt: new Date().toISOString(),
    providerSpecificData: {
      ...(clientId ? { clientId } : {}),
      scopes,
      authMethod: "chatgpt-token-sharing",
    },
  };
  delete mapped.providerSpecificData.reauthRequired;
  if (email) mapped.email = email;
  return mapped;
}

const LEGACY_PSD_KEYS = ["idToken", "chatgptAccountId", "workspaceId", "chatgptPlanType", "reauthRequired"];

async function persistChatGPTConnection(mapped, connectionId) {
  const { createProviderConnection, getProviderConnectionById, updateProviderConnection } = await import("@/models");
  const expiresAt = mapped.expiresIn ? new Date(Date.now() + mapped.expiresIn * 1000).toISOString() : null;
  if (connectionId) {
    const existing = await getProviderConnectionById(String(connectionId));
    if (!existing || existing.provider !== "codex") {
      const err = new Error("Connection to reconnect not found for this provider");
      err.code = "RECONNECT_NOT_FOUND";
      throw err;
    }
    const providerSpecificData = { ...(existing.providerSpecificData || {}), ...mapped.providerSpecificData };
    for (const key of LEGACY_PSD_KEYS) delete providerSpecificData[key];
    const { providerSpecificData: _psd, email, ...tokenFields } = mapped;
    return updateProviderConnection(existing.id, {
      ...tokenFields,
      idToken: undefined,
      ...(email ? { email } : {}),
      expiresAt,
      providerSpecificData,
      testStatus: "active",
    });
  }
  const { idToken: _idToken, ...rest } = mapped;
  if (rest.providerSpecificData) delete rest.providerSpecificData.reauthRequired;
  return createProviderConnection({
    provider: "codex",
    authType: "oauth",
    ...rest,
    expiresAt,
    testStatus: "active",
  });
}

export async function completeChatGPTSignIn({ code, callbackClientId, attempt, jwks, fetchImpl } = {}) {
  if (!attempt) throw new Error("ChatGPT sign-in attempt not found; restart the sign-in");
  const clientId = resolveIssuedClientId(attempt.clientID, callbackClientId);
  let tokens;
  if (fetchImpl) {
    const response = await fetchImpl(CODEX_CONFIG.tokenUrl, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json", "User-Agent": CHATGPT_USER_AGENT },
      body: new URLSearchParams({ grant_type: "authorization_code", client_id: clientId, code, redirect_uri: attempt.redirectUri, code_verifier: attempt.codeVerifier, resource: CODEX_CONFIG.resource || "https://api.openai.com/v1" }),
    });
    if (!response.ok) throw new Error("Token exchange failed: " + (await response.text()));
    tokens = await response.json();
  } else {
    tokens = await exchangeToken(CODEX_CONFIG, code, attempt.redirectUri, attempt.codeVerifier, clientId);
  }
  const scopes = assertTokenSharingScope(tokens);
  if (!tokens.id_token) throw new Error("ChatGPT sign-in did not return an ID token.");
  const email = await verifyChatGPTIdToken(tokens.id_token, clientId, attempt.nonce, jwks);
  const mapped = mapTokens(tokens, { clientId, email, scopes });
  if (attempt.state && !isChatGPTAttemptActive(attempt.state)) {
    throw new Error("ChatGPT sign-in attempt expired or cancelled; restart the sign-in");
  }
  const connection = await persistChatGPTConnection(mapped, attempt.connectionId);
  return { connection, email, clientId, scopes };
}

export const LEGACY_CODEX_CONFIG = CODEX_CONFIG.legacy || {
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

function buildLegacyAuthUrl(config, redirectUri, state, codeChallenge) {
  const cfg = config?.clientId ? config : LEGACY_CODEX_CONFIG;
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

async function exchangeLegacyToken(config, code, redirectUri, codeVerifier) {
  const cfg = config?.clientId ? config : LEGACY_CODEX_CONFIG;
  const response = await fetch(cfg.tokenUrl, {
    method: "POST",
    headers: {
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

function mapLegacyTokens(tokens) {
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

async function persistLegacyConnection(mapped, connectionId) {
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
      throw new Error("This connection uses ChatGPT sign-in. Reconnect it with ChatGPT sign-in instead.");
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

export async function completeLegacySignIn({ code, attempt, fetchImpl } = {}) {
  if (!attempt) throw new Error("Legacy Codex sign-in attempt not found; restart the sign-in");
  let tokens;
  if (fetchImpl) {
    const response = await fetchImpl(LEGACY_CODEX_CONFIG.tokenUrl, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
      body: new URLSearchParams({ grant_type: "authorization_code", client_id: LEGACY_CODEX_CONFIG.clientId, code, redirect_uri: attempt.redirectUri, code_verifier: attempt.codeVerifier }),
    });
    if (!response.ok) throw new Error("Token exchange failed: " + (await response.text()));
    tokens = await response.json();
  } else {
    tokens = await exchangeLegacyToken(LEGACY_CODEX_CONFIG, code, attempt.redirectUri, attempt.codeVerifier);
  }
  const mapped = mapLegacyTokens(tokens);
  if (attempt.state && !isChatGPTAttemptActive(attempt.state)) {
    throw new Error("Legacy Codex sign-in attempt expired or cancelled; restart the sign-in");
  }
  const connection = await persistLegacyConnection(mapped, attempt.connectionId);
  return { connection, email: mapped.email };
}

const codex = {
  config: CODEX_CONFIG,
  legacyConfig: LEGACY_CODEX_CONFIG,
  flowType: "authorization_code_pkce",
  callbackPath: CODEX_CONFIG.callbackPath || "/auth/callback",
  buildAuthUrl,
  exchangeToken,
  mapTokens,
  buildLegacyAuthUrl,
  exchangeLegacyToken,
  mapLegacyTokens,
};

export default codex;
