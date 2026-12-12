import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { SignJWT, generateKeyPair, exportJWK } from "jose";
import chatgpt, {
  assertTokenSharingScope,
  completeChatGPTSignIn,
  resolveIssuedClientId,
  verifyChatGPTIdToken,
} from "../../src/lib/oauth/providers/chatgpt.js";
import {
  CHATGPT_ATTEMPT_TTL_MS,
  cancelChatGPTAttempt,
  claimChatGPTAttempt,
  clearChatGPTAttempt,
  completeChatGPTAttempt,
  failChatGPTAttempt,
  getChatGPTAttempt,
  registerChatGPTAttempt,
} from "../../src/lib/oauth/utils/chatgptAttempts.js";

const modelsMock = vi.hoisted(() => {
  const connections = new Map();
  const createProviderConnection = vi.fn(async (data) => {
    const connection = { id: "conn-new", ...data };
    connections.set(connection.id, connection);
    return connection;
  });
  const getProviderConnectionById = vi.fn(async (id) => connections.get(String(id)) || null);
  const updateProviderConnection = vi.fn(async (id, data) => {
    const existing = connections.get(String(id));
    const updated = { ...existing, ...data, id: existing.id };
    connections.set(existing.id, updated);
    return updated;
  });
  return { connections, createProviderConnection, getProviderConnectionById, updateProviderConnection };
});

vi.mock("@/models", () => ({
  createProviderConnection: modelsMock.createProviderConnection,
  getProviderConnectionById: modelsMock.getProviderConnectionById,
  updateProviderConnection: modelsMock.updateProviderConnection,
}));

vi.mock("next/server", () => ({
  NextResponse: {
    json: (body, init) => ({ status: init?.status || 200, body, json: async () => body }),
  },
}));

vi.mock("@/lib/oauth/providers", () => ({
  getProvider: vi.fn(),
  generateAuthData: vi.fn(),
  exchangeTokens: vi.fn(async () => { throw new Error("exchangeTokens should not be called for chatgpt"); }),
  requestDeviceCode: vi.fn(),
  pollForToken: vi.fn(),
}));

const REDIRECT = "http://127.0.0.1:54321/auth/callback";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("ChatGPT authorize URL", () => {
  it("first sign-in uses dynamic registration client with agent hint and host id", () => {
    const url = new URL(chatgpt.buildAuthUrl(chatgpt.config, REDIRECT, "state-1", "challenge-1", {
      nonce: "nonce-1",
      hostId: "urn:uuid:11111111-1111-4111-8111-111111111111",
    }));
    expect(url.origin + url.pathname).toBe("https://auth.openai.com/api/accounts/authorize");
    expect(url.searchParams.get("client_id")).toBe("dynamic_agent_client");
    expect(url.searchParams.get("agent_name_hint")).toBe("9Router");
    expect(url.searchParams.get("ext_agent_host_id")).toBe("urn:uuid:11111111-1111-4111-8111-111111111111");
    expect(url.searchParams.get("login_hint")).toBeNull();
    expect(url.searchParams.get("response_type")).toBe("code");
    expect(url.searchParams.get("redirect_uri")).toBe(REDIRECT);
    expect(url.searchParams.get("scope")).toContain("resource.invoke");
    expect(url.searchParams.get("scope")).toContain("chatgpt.tokens.use.direct");
    expect(url.searchParams.get("resource")).toBe("https://api.openai.com/v1");
    expect(url.searchParams.get("state")).toBe("state-1");
    expect(url.searchParams.get("nonce")).toBe("nonce-1");
    expect(url.searchParams.get("code_challenge")).toBe("challenge-1");
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
  });

  it("reconnect uses saved client, preselects email, and omits agent hint", () => {
    const url = new URL(chatgpt.buildAuthUrl(chatgpt.config, REDIRECT, "state-2", "challenge-2", {
      nonce: "nonce-2",
      hostId: "urn:uuid:22222222-2222-4222-8222-222222222222",
      savedClientId: "issued-client-9",
      email: "user@example.com",
    }));
    expect(url.searchParams.get("client_id")).toBe("issued-client-9");
    expect(url.searchParams.get("agent_name_hint")).toBeNull();
    expect(url.searchParams.get("login_hint")).toBe("user@example.com");
  });
});

describe("ChatGPT token exchange", () => {
  it("posts authorization_code with issued client, resource, and 9router UA", async () => {
    let seen;
    vi.stubGlobal("fetch", vi.fn(async (url, init) => {
      seen = { url, init };
      return { ok: true, json: async () => ({ access_token: "a", refresh_token: "r", expires_in: 3600, scope: "openid chatgpt.tokens.use.direct", id_token: "id" }) };
    }));
    await chatgpt.exchangeToken(chatgpt.config, "code-1", REDIRECT, "verifier-1", "issued-client-1");
    expect(seen.url).toBe("https://auth.openai.com/api/accounts/oauth/token");
    expect(seen.init.headers["User-Agent"]).toMatch(/^9router\//);
    const body = new URLSearchParams(seen.init.body.toString());
    expect(body.get("grant_type")).toBe("authorization_code");
    expect(body.get("client_id")).toBe("issued-client-1");
    expect(body.get("code")).toBe("code-1");
    expect(body.get("code_verifier")).toBe("verifier-1");
    expect(body.get("redirect_uri")).toBe(REDIRECT);
    expect(body.get("resource")).toBe("https://api.openai.com/v1");
  });

  it("mapTokens stores psd client/scopes/authMethod and never the id token", () => {
    const mapped = chatgpt.mapTokens(
      { access_token: "access-1", refresh_token: "refresh-1", scope: "openid chatgpt.tokens.use.direct", id_token: "secret-id-token" },
      { clientId: "issued-client-1", email: "user@example.com" },
    );
    expect(mapped).toMatchObject({
      accessToken: "access-1",
      refreshToken: "refresh-1",
      expiresIn: 3600,
      email: "user@example.com",
      providerSpecificData: {
        clientId: "issued-client-1",
        scopes: ["openid", "chatgpt.tokens.use.direct"],
        authMethod: "chatgpt-token-sharing",
      },
    });
    expect(mapped.idToken).toBeUndefined();
    expect(JSON.stringify(mapped)).not.toContain("secret-id-token");
  });
});

describe("ChatGPT scope and client resolution", () => {
  it("asserts the token-sharing scope", () => {
    expect(assertTokenSharingScope({ scope: "openid chatgpt.tokens.use.direct" })).toContain("chatgpt.tokens.use.direct");
    expect(() => assertTokenSharingScope({ scope: "openid profile" })).toThrow("finished without token sharing");
    expect(() => assertTokenSharingScope({})).toThrow("finished without token sharing");
  });

  it("resolves issued client ids per upstream rules", () => {
    expect(resolveIssuedClientId("saved-1", "saved-1")).toBe("saved-1");
    expect(resolveIssuedClientId("saved-1", undefined)).toBe("saved-1");
    expect(resolveIssuedClientId(undefined, "issued-1")).toBe("issued-1");
    expect(() => resolveIssuedClientId("saved-1", "other-1")).toThrow("returned a different client");
    expect(() => resolveIssuedClientId(undefined, undefined)).toThrow("did not return a client ID");
  });

  it("completeChatGPTSignIn rejects missing scope and missing id token before persist", async () => {
    const attempt = { nonce: "n-1", codeVerifier: "v-1", redirectUri: REDIRECT };
    const noScope = vi.fn(async () => ({ ok: true, json: async () => ({ access_token: "a", refresh_token: "r", id_token: "id", scope: "openid" }) }));
    await expect(completeChatGPTSignIn({ code: "c", callbackClientId: "issued-1", attempt, fetchImpl: noScope })).rejects.toThrow("finished without token sharing");
    const noIdToken = vi.fn(async () => ({ ok: true, json: async () => ({ access_token: "a", refresh_token: "r", scope: "openid chatgpt.tokens.use.direct" }) }));
    await expect(completeChatGPTSignIn({ code: "c", callbackClientId: "issued-1", attempt, fetchImpl: noIdToken })).rejects.toThrow("did not return an ID token");
    const missingClient = vi.fn(async () => ({ ok: true, json: async () => ({}) }));
    await expect(completeChatGPTSignIn({ code: "c", callbackClientId: undefined, attempt, fetchImpl: missingClient })).rejects.toThrow("did not return a client ID");
    expect(missingClient).not.toHaveBeenCalled();
  });
});

describe("verifyChatGPTIdToken", () => {
  async function makeToken(overrides = {}) {
    const { publicKey, privateKey } = await generateKeyPair("RS256", { extractable: true });
    const jwk = await exportJWK(publicKey);
    jwk.kid = "test-key-1";
    jwk.alg = "RS256";
    jwk.use = "sig";
    const token = await new SignJWT({ email: "user@example.com", nonce: "nonce-1", ...overrides.payload })
      .setProtectedHeader({ alg: "RS256", kid: "test-key-1" })
      .setIssuer("https://auth.openai.com")
      .setAudience(overrides.audience || "issued-client-1")
      .setSubject("subject-1")
      .setExpirationTime("1h")
      .sign(privateKey);
    return { token, jwks: { keys: [jwk] } };
  }

  it("returns the verified email for a valid token", async () => {
    const { token, jwks } = await makeToken();
    await expect(verifyChatGPTIdToken(token, "issued-client-1", "nonce-1", jwks)).resolves.toBe("user@example.com");
  });

  it("collapses nonce and audience mismatches", async () => {
    const badNonce = await makeToken({ payload: { nonce: "other-nonce" } });
    await expect(verifyChatGPTIdToken(badNonce.token, "issued-client-1", "nonce-1", badNonce.jwks)).rejects.toThrow("ChatGPT sign-in returned an invalid ID token.");
    const badAudience = await makeToken({ audience: "someone-else" });
    await expect(verifyChatGPTIdToken(badAudience.token, "issued-client-1", "nonce-1", badAudience.jwks)).rejects.toThrow("ChatGPT sign-in returned an invalid ID token.");
  });
});

describe("ChatGPT attempt store", () => {
  it("claim is single-use", () => {
    const state = "test-attempt-state-1";
    registerChatGPTAttempt({
      state,
      nonce: "n",
      codeVerifier: "v",
      redirectUri: REDIRECT,
      hostId: "urn:uuid:33333333-3333-4333-8333-333333333333",
      phase: "pending",
      createdAt: Date.now(),
      result: {},
    });
    expect(claimChatGPTAttempt(state)).not.toBeNull();
    expect(claimChatGPTAttempt(state)).toBeNull();
    cancelChatGPTAttempt(state);
  });
});

describe("ChatGPT reconnect persist clears reauthRequired", () => {
  beforeEach(() => {
    modelsMock.connections.clear();
    modelsMock.createProviderConnection.mockClear();
    modelsMock.updateProviderConnection.mockClear();
  });

  async function makeReconnectToken() {
    const { publicKey, privateKey } = await generateKeyPair("RS256", { extractable: true });
    const jwk = await exportJWK(publicKey);
    jwk.kid = "test-key-1";
    jwk.alg = "RS256";
    jwk.use = "sig";
    const token = await new SignJWT({ email: "user@example.com", nonce: "nonce-reconnect" })
      .setProtectedHeader({ alg: "RS256", kid: "test-key-1" })
      .setIssuer("https://auth.openai.com")
      .setAudience("issued-client-1")
      .setSubject("subject-1")
      .setExpirationTime("1h")
      .sign(privateKey);
    return { token, jwks: { keys: [jwk] } };
  }

  it("successful reconnect persist removes reauthRequired from the merged psd", async () => {
    const { token, jwks } = await makeReconnectToken();
    modelsMock.connections.set("conn-1", {
      id: "conn-1",
      provider: "chatgpt",
      email: "old@example.com",
      providerSpecificData: {
        clientId: "issued-client-1",
        reauthRequired: true,
        chatgptAccountId: "legacy-account",
        scopes: ["openid"],
      },
    });
    const attempt = {
      nonce: "nonce-reconnect",
      codeVerifier: "verifier-1",
      redirectUri: REDIRECT,
      clientId: "issued-client-1",
      connectionId: "conn-1",
    };
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        access_token: "new-access",
        refresh_token: "new-refresh",
        expires_in: 3600,
        scope: "openid chatgpt.tokens.use.direct",
        id_token: token,
      }),
    }));
    const result = await completeChatGPTSignIn({ code: "code-1", callbackClientId: "issued-client-1", attempt, jwks, fetchImpl });
    expect(result.connection.id).toBe("conn-1");
    expect(result.connection.provider).toBe("chatgpt");
    const persisted = modelsMock.connections.get("conn-1");
    expect(persisted.providerSpecificData).not.toHaveProperty("reauthRequired");
    expect(persisted.providerSpecificData.clientId).toBe("issued-client-1");
    expect(persisted.providerSpecificData).not.toHaveProperty("chatgptAccountId");
    expect(persisted.accessToken).toBe("new-access");
    expect(persisted.testStatus).toBe("active");
    expect(modelsMock.updateProviderConnection).toHaveBeenCalledTimes(1);
  });

  it("aborts persistence when the attempt is cancelled during exchange", async () => {
    const { token, jwks } = await makeReconnectToken();
    modelsMock.connections.set("conn-1", {
      id: "conn-1",
      provider: "chatgpt",
      providerSpecificData: { clientId: "issued-client-1", reauthRequired: true },
    });
    const attempt = registerChatGPTAttempt({
      state: "attempt-cancelled-exchange",
      nonce: "nonce-reconnect",
      codeVerifier: "verifier-1",
      redirectUri: REDIRECT,
      clientId: "issued-client-1",
      connectionId: "conn-1",
      phase: "pending",
      createdAt: Date.now(),
      result: {},
    });
    const claimed = claimChatGPTAttempt(attempt.state);
    cancelChatGPTAttempt(attempt.state);
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        access_token: "new-access",
        refresh_token: "new-refresh",
        expires_in: 3600,
        scope: "openid chatgpt.tokens.use.direct",
        id_token: token,
      }),
    }));
    await expect(completeChatGPTSignIn({ code: "code-1", callbackClientId: "issued-client-1", attempt: claimed, jwks, fetchImpl })).rejects.toThrow(/expired or cancelled/);
    expect(modelsMock.updateProviderConnection).not.toHaveBeenCalled();
    expect(modelsMock.createProviderConnection).not.toHaveBeenCalled();
    clearChatGPTAttempt(attempt.state);
  });

  it("aborts persistence when the attempt expires during exchange", async () => {
    const { token, jwks } = await makeReconnectToken();
    modelsMock.connections.set("conn-1", {
      id: "conn-1",
      provider: "chatgpt",
      providerSpecificData: { clientId: "issued-client-1", reauthRequired: true },
    });
    const attempt = registerChatGPTAttempt({
      state: "attempt-expired-exchange",
      nonce: "nonce-reconnect",
      codeVerifier: "verifier-1",
      redirectUri: REDIRECT,
      clientId: "issued-client-1",
      connectionId: "conn-1",
      phase: "pending",
      createdAt: Date.now(),
      result: {},
    });
    const claimed = claimChatGPTAttempt(attempt.state);
    claimed.createdAt = Date.now() - CHATGPT_ATTEMPT_TTL_MS - 1000;
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        access_token: "new-access",
        refresh_token: "new-refresh",
        expires_in: 3600,
        scope: "openid chatgpt.tokens.use.direct",
        id_token: token,
      }),
    }));
    await expect(completeChatGPTSignIn({ code: "code-1", callbackClientId: "issued-client-1", attempt: claimed, jwks, fetchImpl })).rejects.toThrow(/expired or cancelled/);
    expect(modelsMock.updateProviderConnection).not.toHaveBeenCalled();
    expect(modelsMock.createProviderConnection).not.toHaveBeenCalled();
  });

  it("mapTokens output never carries reauthRequired", () => {
    const mapped = chatgpt.mapTokens(
      { access_token: "a", refresh_token: "r", scope: "openid chatgpt.tokens.use.direct", id_token: "secret" },
      { clientId: "issued-client-1", email: "user@example.com" },
    );
    expect(mapped.providerSpecificData).not.toHaveProperty("reauthRequired");
  });
});

describe("ChatGPT exchange attempt binding", () => {
  let routePost;

  function registerExchangeAttempt(state, extra = {}) {
    return registerChatGPTAttempt({
      state,
      nonce: "nonce-exchange",
      codeVerifier: "verifier-exchange",
      redirectUri: REDIRECT,
      clientId: extra.clientId,
      connectionId: extra.connectionId,
      phase: "pending",
      createdAt: Date.now(),
      result: {},
    });
  }

  async function postChatGPTExchange(body) {
    if (!routePost) {
      ({ POST: routePost } = await import("../../src/app/api/oauth/[provider]/[action]/route.js"));
    }
    return routePost(
      new Request("http://localhost/api/oauth/chatgpt/exchange", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
      { params: Promise.resolve({ provider: "chatgpt", action: "exchange" }) },
    );
  }

  it("rejects a state that does not match a registered attempt and does not consume it", async () => {
    registerExchangeAttempt("exchange-state-good");
    const res = await postChatGPTExchange({ code: "code-1", state: "exchange-state-other" });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/not found/);
    expect(getChatGPTAttempt("exchange-state-good")?.phase).toBe("pending");
    cancelChatGPTAttempt("exchange-state-good");
  });

  it("rejects conflicting body and callback URL states without claiming", async () => {
    registerExchangeAttempt("exchange-state-conflict");
    const res = await postChatGPTExchange({
      code: REDIRECT + "?code=code-1&state=exchange-state-other&client_id=issued-client-1",
      state: "exchange-state-conflict",
    });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/different sign-in/);
    expect(getChatGPTAttempt("exchange-state-conflict")?.phase).toBe("pending");
    cancelChatGPTAttempt("exchange-state-conflict");
  });

  it("rejects a body-supplied different connectionId on reconnect", async () => {
    registerExchangeAttempt("exchange-state-conn-a", { clientId: "issued-client-1", connectionId: "conn-1" });
    const resA = await postChatGPTExchange({ code: "code-1", state: "exchange-state-conn-a", reconnectConnectionId: "conn-other" });
    expect(resA.status).toBe(400);
    expect(resA.body.error).toMatch(/Reconnect target/);
    expect(getChatGPTAttempt("exchange-state-conn-a")?.phase).toBe("error");
    clearChatGPTAttempt("exchange-state-conn-a");

    registerExchangeAttempt("exchange-state-conn-b", { clientId: "issued-client-1", connectionId: "conn-1" });
    const resB = await postChatGPTExchange({ code: "code-1", state: "exchange-state-conn-b", connectionId: "conn-other" });
    expect(resB.status).toBe(400);
    expect(resB.body.error).toMatch(/Reconnect target/);
    clearChatGPTAttempt("exchange-state-conn-b");
  });

  it("rejects a body client_id that differs from the saved client on reconnect", async () => {
    registerExchangeAttempt("exchange-state-client", { clientId: "issued-client-1", connectionId: "conn-1" });
    const res = await postChatGPTExchange({ code: "code-1", state: "exchange-state-client", client_id: "other-client" });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/different client/);
    expect(getChatGPTAttempt("exchange-state-client")?.phase).toBe("error");
    clearChatGPTAttempt("exchange-state-client");
  });

  it("second exchange for an already claimed attempt fails", async () => {
    registerExchangeAttempt("exchange-state-duplicate");
    expect(claimChatGPTAttempt("exchange-state-duplicate")).not.toBeNull();
    const res = await postChatGPTExchange({ code: "code-1", state: "exchange-state-duplicate" });
    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/already received/);
    clearChatGPTAttempt("exchange-state-duplicate");
  });
});

describe("ChatGPT attempt expiry and terminal retention", () => {
  it("expired pending attempts are cleaned up on read", () => {
    registerChatGPTAttempt({
      state: "attempt-expired-pending",
      nonce: "n",
      codeVerifier: "v",
      redirectUri: REDIRECT,
      phase: "pending",
      createdAt: Date.now() - CHATGPT_ATTEMPT_TTL_MS - 1000,
      result: {},
    });
    expect(getChatGPTAttempt("attempt-expired-pending")).toBeNull();
  });

  it("exchanging attempts expire at the deadline and close the loopback", () => {
    const loopback = { closed: false, close() { this.closed = true; } };
    registerChatGPTAttempt({
      state: "attempt-expired-exchanging",
      nonce: "n",
      codeVerifier: "v",
      redirectUri: REDIRECT,
      phase: "pending",
      createdAt: Date.now(),
      result: {},
      loopback,
    });
    const claimed = claimChatGPTAttempt("attempt-expired-exchanging");
    expect(claimed.phase).toBe("exchanging");
    claimed.createdAt = Date.now() - CHATGPT_ATTEMPT_TTL_MS - 1000;
    expect(getChatGPTAttempt("attempt-expired-exchanging")).toBeNull();
    expect(loopback.closed).toBe(true);
  });

  it("terminal done records retain only minimal status fields and purge after grace", () => {
    registerChatGPTAttempt({
      state: "attempt-terminal-done",
      nonce: "n-secret",
      codeVerifier: "v-secret",
      redirectUri: REDIRECT,
      clientId: "issued-client-1",
      connectionId: "conn-9",
      phase: "pending",
      createdAt: Date.now(),
      result: {},
    });
    claimChatGPTAttempt("attempt-terminal-done");
    completeChatGPTAttempt("attempt-terminal-done", "conn-9");
    const terminal = getChatGPTAttempt("attempt-terminal-done");
    expect(terminal.phase).toBe("done");
    expect(terminal.result).toEqual({ connectionId: "conn-9" });
    expect(terminal).not.toHaveProperty("codeVerifier");
    expect(terminal).not.toHaveProperty("nonce");
    expect(terminal).not.toHaveProperty("redirectUri");
    expect(terminal).not.toHaveProperty("clientId");
    expect(terminal).not.toHaveProperty("connectionId");
    terminal._expiresAt = Date.now() - 1;
    expect(getChatGPTAttempt("attempt-terminal-done")).toBeNull();
  });

  it("terminal error records retain only the error message", () => {
    registerChatGPTAttempt({
      state: "attempt-terminal-error",
      nonce: "n-secret",
      codeVerifier: "v-secret",
      redirectUri: REDIRECT,
      phase: "pending",
      createdAt: Date.now(),
      result: {},
    });
    claimChatGPTAttempt("attempt-terminal-error");
    failChatGPTAttempt("attempt-terminal-error", new Error("boom"));
    const terminal = getChatGPTAttempt("attempt-terminal-error");
    expect(terminal.phase).toBe("error");
    expect(terminal.result).toEqual({ error: "boom" });
    expect(terminal).not.toHaveProperty("codeVerifier");
    clearChatGPTAttempt("attempt-terminal-error");
  });
});
