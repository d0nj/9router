import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import codex, { completeCodexSignIn } from "../../src/lib/oauth/providers/codex.js";
import { isChatGPTSharingConnection, isLegacyCodexConnection } from "../../open-sse/shared/chatgptSharing.js";
import {
  CODEX_ATTEMPT_TTL_MS,
  cancelCodexAttempt,
  claimCodexAttempt,
  clearCodexAttempt,
  completeCodexAttempt,
  failCodexAttempt,
  getCodexAttempt,
  registerCodexAttempt,
} from "../../src/lib/oauth/utils/codexAttempts.js";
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
  exchangeTokens: vi.fn(async () => { throw new Error("exchangeTokens should not be called for codex"); }),
  requestDeviceCode: vi.fn(),
  pollForToken: vi.fn(),
}));

const REDIRECT = "http://127.0.0.1:54321/auth/callback";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Codex attempt store", () => {
  it("claim is single-use", () => {
    const state = "test-attempt-state-1";
    registerCodexAttempt({
      state,
      nonce: "n",
      codeVerifier: "v",
      redirectUri: REDIRECT,
      hostId: "urn:uuid:33333333-3333-4333-8333-333333333333",
      phase: "pending",
      createdAt: Date.now(),
      result: {},
    });
    expect(claimCodexAttempt(state)).not.toBeNull();
    expect(claimCodexAttempt(state)).toBeNull();
    cancelCodexAttempt(state);
  });
});

describe("Codex reconnect persist clears reauthRequired", () => {
  beforeEach(() => {
    modelsMock.connections.clear();
    modelsMock.createProviderConnection.mockClear();
    modelsMock.updateProviderConnection.mockClear();
  });

  function legacyToken() {
    const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString("base64url");
    return b64({ alg: "none", typ: "JWT" }) + "." + b64({
      email: "user@example.com",
      "https://api.openai.com/auth": { chatgpt_account_id: "acct-new", chatgpt_plan_type: "plus" },
    }) + ".sig";
  }

  it("successful reconnect persist removes reauthRequired from the merged psd", async () => {
    modelsMock.connections.set("conn-1", {
      id: "conn-1",
      provider: "codex",
      email: "old@example.com",
      providerSpecificData: {
        authMethod: "codex-legacy",
        reauthRequired: true,
        chatgptAccountId: "legacy-account",
        workspaceId: "legacy-account",
      },
    });
    const attempt = {
      codeVerifier: "verifier-1",
      redirectUri: REDIRECT,
      connectionId: "conn-1",
    };
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        access_token: "new-access",
        refresh_token: "new-refresh",
        expires_in: 3600,
        id_token: legacyToken(),
      }),
    }));
    const result = await completeCodexSignIn({ code: "code-1", attempt, fetchImpl });
    expect(result.connection.id).toBe("conn-1");
    const persisted = modelsMock.connections.get("conn-1");
    expect(persisted.providerSpecificData).not.toHaveProperty("reauthRequired");
    expect(persisted.providerSpecificData.chatgptAccountId).toBe("acct-new");
    expect(persisted.providerSpecificData.workspaceId).toBe("acct-new");
    expect(persisted.providerSpecificData.authMethod).toBe("codex-legacy");
    expect(persisted.providerSpecificData.clientId).toBeUndefined();
    expect(persisted.accessToken).toBe("new-access");
    expect(persisted.testStatus).toBe("active");
    expect(modelsMock.updateProviderConnection).toHaveBeenCalledTimes(1);
  });

  it("aborts persistence when the attempt is cancelled during exchange", async () => {
    modelsMock.connections.set("conn-1", {
      id: "conn-1",
      provider: "codex",
      providerSpecificData: { authMethod: "codex-legacy", reauthRequired: true },
    });
    const attempt = registerCodexAttempt({
      state: "attempt-cancelled-exchange",
      codeVerifier: "verifier-1",
      redirectUri: REDIRECT,
      connectionId: "conn-1",
      phase: "pending",
      createdAt: Date.now(),
      result: {},
    });
    const claimed = claimCodexAttempt(attempt.state);
    cancelCodexAttempt(attempt.state);
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        access_token: "new-access",
        refresh_token: "new-refresh",
        expires_in: 3600,
        id_token: legacyToken(),
      }),
    }));
    await expect(completeCodexSignIn({ code: "code-1", attempt: claimed, fetchImpl })).rejects.toThrow(/expired or cancelled/);
    expect(modelsMock.updateProviderConnection).not.toHaveBeenCalled();
    expect(modelsMock.createProviderConnection).not.toHaveBeenCalled();
    clearCodexAttempt(attempt.state);
  });

  it("aborts persistence when the attempt expires during exchange", async () => {
    modelsMock.connections.set("conn-1", {
      id: "conn-1",
      provider: "codex",
      providerSpecificData: { authMethod: "codex-legacy", reauthRequired: true },
    });
    const attempt = registerCodexAttempt({
      state: "attempt-expired-exchange",
      codeVerifier: "verifier-1",
      redirectUri: REDIRECT,
      connectionId: "conn-1",
      phase: "pending",
      createdAt: Date.now(),
      result: {},
    });
    const claimed = claimCodexAttempt(attempt.state);
    claimed.createdAt = Date.now() - CODEX_ATTEMPT_TTL_MS - 1000;
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        access_token: "new-access",
        refresh_token: "new-refresh",
        expires_in: 3600,
        id_token: legacyToken(),
      }),
    }));
    await expect(completeCodexSignIn({ code: "code-1", attempt: claimed, fetchImpl })).rejects.toThrow(/expired or cancelled/);
    expect(modelsMock.updateProviderConnection).not.toHaveBeenCalled();
    expect(modelsMock.createProviderConnection).not.toHaveBeenCalled();
  });

  it("mapTokens output never carries reauthRequired", () => {
    const mapped = codex.mapTokens({ access_token: "a", refresh_token: "r", id_token: legacyToken() });
    expect(mapped.providerSpecificData).not.toHaveProperty("reauthRequired");
  });
});
describe("Codex exchange attempt binding", () => {
  let routePost;

  function registerExchangeAttempt(state, extra = {}) {
    return registerCodexAttempt({
      state,
      nonce: "nonce-exchange",
      codeVerifier: "verifier-exchange",
      redirectUri: REDIRECT,
      clientID: extra.clientID,
      connectionId: extra.connectionId,
      phase: "pending",
      createdAt: Date.now(),
      result: {},
    });
  }

  async function postCodexExchange(body) {
    if (!routePost) {
      ({ POST: routePost } = await import("../../src/app/api/oauth/[provider]/[action]/route.js"));
    }
    return routePost(
      new Request("http://localhost/api/oauth/codex/exchange", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
      { params: Promise.resolve({ provider: "codex", action: "exchange" }) },
    );
  }

  it("rejects a state that does not match a registered attempt and does not consume it", async () => {
    registerExchangeAttempt("exchange-state-good");
    const res = await postCodexExchange({ code: "code-1", state: "exchange-state-other" });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/not found/);
    expect(getCodexAttempt("exchange-state-good")?.phase).toBe("pending");
    cancelCodexAttempt("exchange-state-good");
  });

  it("rejects conflicting body and callback URL states without claiming", async () => {
    registerExchangeAttempt("exchange-state-conflict");
    const res = await postCodexExchange({
      code: REDIRECT + "?code=code-1&state=exchange-state-other&client_id=issued-client-1",
      state: "exchange-state-conflict",
    });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/different sign-in/);
    expect(getCodexAttempt("exchange-state-conflict")?.phase).toBe("pending");
    cancelCodexAttempt("exchange-state-conflict");
  });

  it("rejects a body-supplied different connectionId on reconnect", async () => {
    registerExchangeAttempt("exchange-state-conn-a", { clientID: "issued-client-1", connectionId: "conn-1" });
    const resA = await postCodexExchange({ code: "code-1", state: "exchange-state-conn-a", reconnectConnectionId: "conn-other" });
    expect(resA.status).toBe(400);
    expect(resA.body.error).toMatch(/Reconnect target/);
    expect(getCodexAttempt("exchange-state-conn-a")?.phase).toBe("error");
    clearCodexAttempt("exchange-state-conn-a");

    registerExchangeAttempt("exchange-state-conn-b", { clientID: "issued-client-1", connectionId: "conn-1" });
    const resB = await postCodexExchange({ code: "code-1", state: "exchange-state-conn-b", connectionId: "conn-other" });
    expect(resB.status).toBe(400);
    expect(resB.body.error).toMatch(/Reconnect target/);
    clearCodexAttempt("exchange-state-conn-b");
  });

  it("second exchange for an already claimed attempt fails", async () => {
    registerExchangeAttempt("exchange-state-duplicate");
    expect(claimCodexAttempt("exchange-state-duplicate")).not.toBeNull();
    const res = await postCodexExchange({ code: "code-1", state: "exchange-state-duplicate" });
    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/already received/);
    clearCodexAttempt("exchange-state-duplicate");
  });
});

describe("Codex attempt expiry and terminal retention", () => {
  it("expired pending attempts are cleaned up on read", () => {
    registerCodexAttempt({
      state: "attempt-expired-pending",
      nonce: "n",
      codeVerifier: "v",
      redirectUri: REDIRECT,
      phase: "pending",
      createdAt: Date.now() - CODEX_ATTEMPT_TTL_MS - 1000,
      result: {},
    });
    expect(getCodexAttempt("attempt-expired-pending")).toBeNull();
  });

  it("exchanging attempts expire at the deadline and close the loopback", () => {
    const loopback = { closed: false, close() { this.closed = true; } };
    registerCodexAttempt({
      state: "attempt-expired-exchanging",
      nonce: "n",
      codeVerifier: "v",
      redirectUri: REDIRECT,
      phase: "pending",
      createdAt: Date.now(),
      result: {},
      loopback,
    });
    const claimed = claimCodexAttempt("attempt-expired-exchanging");
    expect(claimed.phase).toBe("exchanging");
    claimed.createdAt = Date.now() - CODEX_ATTEMPT_TTL_MS - 1000;
    expect(getCodexAttempt("attempt-expired-exchanging")).toBeNull();
    expect(loopback.closed).toBe(true);
  });

  it("terminal done records retain only minimal status fields and purge after grace", () => {
    registerCodexAttempt({
      state: "attempt-terminal-done",
      nonce: "n-secret",
      codeVerifier: "v-secret",
      redirectUri: REDIRECT,
      clientID: "issued-client-1",
      connectionId: "conn-9",
      phase: "pending",
      createdAt: Date.now(),
      result: {},
    });
    claimCodexAttempt("attempt-terminal-done");
    completeCodexAttempt("attempt-terminal-done", "conn-9");
    const terminal = getCodexAttempt("attempt-terminal-done");
    expect(terminal.phase).toBe("done");
    expect(terminal.result).toEqual({ connectionId: "conn-9" });
    expect(terminal).not.toHaveProperty("codeVerifier");
    expect(terminal).not.toHaveProperty("nonce");
    expect(terminal).not.toHaveProperty("redirectUri");
    expect(terminal).not.toHaveProperty("clientID");
    expect(terminal).not.toHaveProperty("connectionId");
    terminal._expiresAt = Date.now() - 1;
    expect(getCodexAttempt("attempt-terminal-done")).toBeNull();
  });

  it("terminal error records retain only the error message", () => {
    registerCodexAttempt({
      state: "attempt-terminal-error",
      nonce: "n-secret",
      codeVerifier: "v-secret",
      redirectUri: REDIRECT,
      phase: "pending",
      createdAt: Date.now(),
      result: {},
    });
    claimCodexAttempt("attempt-terminal-error");
    failCodexAttempt("attempt-terminal-error", new Error("boom"));
    const terminal = getCodexAttempt("attempt-terminal-error");
    expect(terminal.phase).toBe("error");
    expect(terminal.result).toEqual({ error: "boom" });
    expect(terminal).not.toHaveProperty("codeVerifier");
    clearCodexAttempt("attempt-terminal-error");
  });
});

describe("Codex legacy sign-in", () => {
  beforeEach(() => {
    modelsMock.connections.clear();
    modelsMock.createProviderConnection.mockClear();
    modelsMock.updateProviderConnection.mockClear();
  });

  function legacyIdToken() {
    const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString("base64url");
    return b64({ alg: "none", typ: "JWT" }) + "." + b64({
      email: "legacy@example.com",
      "https://api.openai.com/auth": { chatgpt_account_id: "acct-123", chatgpt_plan_type: "plus" },
    }) + ".sig";
  }

  it("buildAuthUrl uses the legacy client, core scopes and simplified-flow params without resource", () => {
    const url = new URL(codex.buildAuthUrl(codex.config, REDIRECT, "state-legacy", "challenge-legacy"));
    expect(url.origin + url.pathname).toBe("https://auth.openai.com/oauth/authorize");
    expect(url.searchParams.get("client_id")).toBe("app_EMoamEEZ73f0CkXaXp7hrann");
    expect(url.searchParams.get("scope")).toContain("offline_access");
    expect(url.searchParams.get("scope")).toContain("api.connectors.invoke");
    expect(url.searchParams.get("id_token_add_organizations")).toBe("true");
    expect(url.searchParams.get("codex_cli_simplified_flow")).toBe("true");
    expect(url.searchParams.get("originator")).toBe("codex_cli_rs");
    expect(url.searchParams.get("resource")).toBeNull();
    expect(url.searchParams.get("nonce")).toBeNull();
    expect(url.searchParams.get("state")).toBe("state-legacy");
    expect(url.searchParams.get("code_challenge")).toBe("challenge-legacy");
  });

  it("exchangeToken posts the legacy authorization_code grant without resource", async () => {
    let seen;
    vi.stubGlobal("fetch", vi.fn(async (url, init) => {
      seen = { url, init };
      return { ok: true, json: async () => ({ access_token: "a", refresh_token: "r" }) };
    }));
    await codex.exchangeToken(codex.config, "code-1", REDIRECT, "verifier-1");
    expect(seen.url).toBe("https://auth.openai.com/oauth/token");
    const body = new URLSearchParams(seen.init.body.toString());
    expect(body.get("grant_type")).toBe("authorization_code");
    expect(body.get("client_id")).toBe("app_EMoamEEZ73f0CkXaXp7hrann");
    expect(body.get("code")).toBe("code-1");
    expect(body.get("code_verifier")).toBe("verifier-1");
    expect(body.get("resource")).toBeNull();
  });

  it("mapTokens stores the id token and legacy PSD keys without a sharing client", () => {
    const jwt = legacyIdToken();
    const mapped = codex.mapTokens({ access_token: "access-1", refresh_token: "refresh-1", id_token: jwt, expires_in: 3600 });
    expect(mapped.idToken).toBe(jwt);
    expect(mapped.email).toBe("legacy@example.com");
    expect(mapped.providerSpecificData).toEqual({
      authMethod: "codex-legacy",
      chatgptAccountId: "acct-123",
      workspaceId: "acct-123",
      chatgptPlanType: "plus",
    });
    expect(mapped.providerSpecificData.clientId).toBeUndefined();
    expect(isChatGPTSharingConnection({ provider: "codex", providerSpecificData: mapped.providerSpecificData })).toBe(false);
    expect(isLegacyCodexConnection({ provider: "codex", providerSpecificData: mapped.providerSpecificData })).toBe(true);
  });

  it("completeCodexSignIn persists a normal codex oauth connection with legacy PSD", async () => {
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      json: async () => ({ access_token: "legacy-access", refresh_token: "legacy-refresh", id_token: legacyIdToken(), expires_in: 3600 }),
    }));
    const attempt = { codeVerifier: "verifier-legacy", redirectUri: REDIRECT };
    const { connection } = await completeCodexSignIn({ code: "code-legacy", attempt, fetchImpl });
    expect(modelsMock.createProviderConnection).toHaveBeenCalledTimes(1);
    const created = modelsMock.createProviderConnection.mock.calls[0][0];
    expect(created.provider).toBe("codex");
    expect(created.authType).toBe("oauth");
    expect(created.accessToken).toBe("legacy-access");
    expect(created.providerSpecificData.clientId).toBeUndefined();
    expect(created.providerSpecificData.authMethod).toBe("codex-legacy");
    expect(isChatGPTSharingConnection(connection)).toBe(false);
    expect(isLegacyCodexConnection(connection)).toBe(true);
  });

  it("completeCodexSignIn refuses to reconnect an old sharing row", async () => {
    modelsMock.connections.set("conn-sharing", {
      id: "conn-sharing",
      provider: "codex",
      providerSpecificData: { clientId: "oaiapp_x", authMethod: "chatgpt-token-sharing" },
    });
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      json: async () => ({ access_token: "a", refresh_token: "r", id_token: legacyIdToken(), expires_in: 3600 }),
    }));
    const attempt = { codeVerifier: "verifier-legacy", redirectUri: REDIRECT, connectionId: "conn-sharing" };
    await expect(completeCodexSignIn({ code: "code-legacy", attempt, fetchImpl })).rejects.toThrow(/re-authentication/i);
    expect(modelsMock.updateProviderConnection).not.toHaveBeenCalled();
  });
});
