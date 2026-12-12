import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.setConfig({ testTimeout: 30000 });

const db = vi.hoisted(() => ({
  getProviderConnectionById: vi.fn(),
  updateProviderConnection: vi.fn(),
}));

vi.mock("@/lib/localDb", () => db);
vi.mock("../../src/lib/localDb.js", () => db);
vi.mock("open-sse/services/projectId.js", () => ({
  getProjectIdForConnection: vi.fn(async () => null),
  invalidateProjectId: vi.fn(),
  removeConnection: vi.fn(),
}));
vi.mock("../../open-sse/utils/proxyFetch.js", () => ({
  proxyAwareFetch: vi.fn(async (url, options) => global.fetch(url, options)),
  default: vi.fn(async (url, options) => global.fetch(url, options)),
}));

const originalFetch = global.fetch;
const CLIENT_ID = "issued-client-1";

function tokenResponse(payload) {
  return {
    ok: true,
    status: 200,
    json: () => Promise.resolve(payload),
    text: () => Promise.resolve(JSON.stringify(payload)),
  };
}

function chatgptRow(overrides = {}) {
  return {
    id: "conn-chatgpt-1",
    provider: "chatgpt",
    authType: "oauth",
    isActive: true,
    accessToken: "at-old",
    refreshToken: "rt-old",
    expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    expiresIn: 3600,
    lastRefreshAt: "2026-01-01T00:00:00.000Z",
    providerSpecificData: {
      clientId: CLIENT_ID,
      authMethod: "chatgpt-token-sharing",
      scopes: ["openid"],
    },
    ...overrides,
  };
}

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  db.updateProviderConnection.mockImplementation(async (id, payload) => ({ id, ...payload }));
  global.fetch = originalFetch;
});

afterEach(() => {
  global.fetch = originalFetch;
});

describe("refreshChatGPTToken", () => {
  it("posts exact form fields including client_id and resource, parses scopes, drops idToken", async () => {
    const { refreshChatGPTToken } = await import("../../open-sse/services/tokenRefresh.js");
    const fetchMock = vi.fn().mockResolvedValue(tokenResponse({
      access_token: "new-access",
      refresh_token: "rotated-refresh-token",
      id_token: "ignored-id-token",
      expires_in: 3600,
      scope: "openid chatgpt.tokens.use.direct",
    }));
    global.fetch = fetchMock;
    const result = await refreshChatGPTToken("rt-form-1", null, CLIENT_ID);
    expect(result.accessToken).toBe("new-access");
    expect(result.refreshToken).toBe("rotated-refresh-token");
    expect(result.expiresIn).toBe(3600);
    expect(result.idToken).toBeUndefined();
    expect(result.scopes).toEqual(["openid", "chatgpt.tokens.use.direct"]);
    expect(result.providerSpecificData).toEqual({ scopes: ["openid", "chatgpt.tokens.use.direct"] });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toContain("auth.openai.com");
    expect(init.method).toBe("POST");
    expect(init.headers).toEqual({
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    });
    expect(Object.fromEntries(new URLSearchParams(String(init.body)).entries())).toEqual({
      grant_type: "refresh_token",
      client_id: CLIENT_ID,
      refresh_token: "rt-form-1",
      resource: "https://api.openai.com/v1",
    });
  });

  it("keeps old refresh_token and defaults expiresIn when server omits them", async () => {
    const { refreshChatGPTToken } = await import("../../open-sse/services/tokenRefresh.js");
    global.fetch = vi.fn().mockResolvedValue(tokenResponse({ access_token: "access-2" }));
    const result = await refreshChatGPTToken("rt-keep-1", null, CLIENT_ID);
    expect(result.refreshToken).toBe("rt-keep-1");
    expect(result.expiresIn).toBe(3600);
    expect(result.scopes).toBeUndefined();
    expect(result.providerSpecificData).toBeUndefined();
  });

  it("returns permanent missing_client_id without calling upstream", async () => {
    const { refreshChatGPTToken } = await import("../../open-sse/services/tokenRefresh.js");
    const fetchMock = vi.fn().mockRejectedValue(new Error("must not be called"));
    global.fetch = fetchMock;
    const result = await refreshChatGPTToken("rt-missing-client", null, undefined);
    expect(result).toEqual({ error: "unrecoverable_refresh_error", code: "missing_client_id" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("maps invalid_grant to a permanent unrecoverable error", async () => {
    const { refreshChatGPTToken } = await import("../../open-sse/services/tokenRefresh.js");
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 400,
      text: () => Promise.resolve(JSON.stringify({ error: "invalid_grant" })),
      json: () => Promise.resolve({}),
    });
    const result = await refreshChatGPTToken("rt-revoked-1", null, CLIENT_ID);
    expect(result).toEqual({ error: "unrecoverable_refresh_error", code: "invalid_grant" });
  });

  it("dispatches chatgpt through refreshTokenByProvider with the issued clientId", async () => {
    const { refreshTokenByProvider } = await import("../../open-sse/services/tokenRefresh.js");
    const fetchMock = vi.fn().mockResolvedValue(tokenResponse({
      access_token: "dispatch-access",
      refresh_token: "dispatch-rotated",
      expires_in: 3600,
    }));
    global.fetch = fetchMock;
    const result = await refreshTokenByProvider("chatgpt", {
      refreshToken: "rt-dispatch-1",
      providerSpecificData: { clientId: CLIENT_ID, authMethod: "chatgpt-token-sharing" },
    }, null);
    expect(result.accessToken).toBe("dispatch-access");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const body = Object.fromEntries(new URLSearchParams(String(fetchMock.mock.calls[0][1].body)).entries());
    expect(body).toEqual({
      grant_type: "refresh_token",
      client_id: CLIENT_ID,
      refresh_token: "rt-dispatch-1",
      resource: "https://api.openai.com/v1",
    });
  });
});

describe("mergeRefreshedCredentials chatgpt preservation", () => {
  it("preserves clientId/authMethod, adopts new scopes, clears reauth, never inherits idToken", async () => {
    const { mergeRefreshedCredentials } = await import("../../open-sse/services/oauthCredentialManager.js");
    const merged = mergeRefreshedCredentials("chatgpt", {
      refreshToken: "rt-old-merge",
      idToken: "old-id-token",
      providerSpecificData: {
        clientId: CLIENT_ID,
        authMethod: "chatgpt-token-sharing",
        scopes: ["openid"],
        reauthRequired: true,
      },
    }, {
      accessToken: "at-merged",
      refreshToken: "rt-merged",
      expiresIn: 3600,
      scopes: ["openid", "chatgpt.tokens.use.direct"],
      providerSpecificData: {
        clientId: "other-client",
        authMethod: "other-method",
        scopes: ["openid", "chatgpt.tokens.use.direct"],
      },
    });
    expect(merged.accessToken).toBe("at-merged");
    expect(merged.idToken).toBeUndefined();
    expect(merged.providerSpecificData.clientId).toBe(CLIENT_ID);
    expect(merged.providerSpecificData.authMethod).toBe("chatgpt-token-sharing");
    expect(merged.providerSpecificData.scopes).toEqual(["openid", "chatgpt.tokens.use.direct"]);
    expect(merged.providerSpecificData.reauthRequired).toBeUndefined();
  });

  it("preserves stored scopes when refresh omits scope", async () => {
    const { mergeRefreshedCredentials } = await import("../../open-sse/services/oauthCredentialManager.js");
    const merged = mergeRefreshedCredentials("chatgpt", {
      refreshToken: "rt-old-merge-2",
      providerSpecificData: { clientId: CLIENT_ID, authMethod: "chatgpt-token-sharing", scopes: ["openid"] },
    }, { accessToken: "at-merged-2", refreshToken: "rt-merged-2", expiresIn: 3600 });
    expect(merged.providerSpecificData.scopes).toEqual(["openid"]);
    expect(merged.providerSpecificData.clientId).toBe(CLIENT_ID);
  });
});

describe("oauthCredentialManager lock for chatgpt", () => {
  it("dedupes concurrent refreshes for the same token generation", async () => {
    const { refreshProviderCredentials } = await import("../../open-sse/services/oauthCredentialManager.js");
    const fetchMock = vi.fn().mockResolvedValue(tokenResponse({
      access_token: "lock-access",
      refresh_token: "lock-rotated",
      expires_in: 3600,
    }));
    global.fetch = fetchMock;
    const credentials = {
      connectionId: "cgpt-lock-same",
      refreshToken: "rt-lock-same",
      providerSpecificData: { clientId: CLIENT_ID, authMethod: "chatgpt-token-sharing" },
    };
    const [first, second] = await Promise.all([
      refreshProviderCredentials("chatgpt", credentials, null),
      refreshProviderCredentials("chatgpt", credentials, null),
    ]);
    expect(first.accessToken).toBe("lock-access");
    expect(second.accessToken).toBe("lock-access");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("separates concurrent refreshes across generations of the same connection", async () => {
    const { refreshProviderCredentials } = await import("../../open-sse/services/oauthCredentialManager.js");
    const fetchMock = vi.fn(async (_url, init) => {
      const refreshToken = new URLSearchParams(String(init.body)).get("refresh_token");
      return tokenResponse({
        access_token: "at-for-" + refreshToken,
        refresh_token: "rotated-" + refreshToken,
        expires_in: 3600,
      });
    });
    global.fetch = fetchMock;
    const base = {
      connectionId: "cgpt-lock-generations",
      providerSpecificData: { clientId: CLIENT_ID, authMethod: "chatgpt-token-sharing" },
    };
    const [genA, genB] = await Promise.all([
      refreshProviderCredentials("chatgpt", { ...base, refreshToken: "rt-gen-a" }, null),
      refreshProviderCredentials("chatgpt", { ...base, refreshToken: "rt-gen-b" }, null),
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(genA.accessToken).toBe("at-for-rt-gen-a");
    expect(genB.accessToken).toBe("at-for-rt-gen-b");
    expect(genA.refreshToken).toBe("rotated-rt-gen-a");
    expect(genB.refreshToken).toBe("rotated-rt-gen-b");
  });
});

describe("SSE refreshChatGPTAndPersist", () => {
  it("adopts newer DB tokens instead of refreshing with a stale snapshot", async () => {
    const snapshot = chatgptRow({ refreshToken: "rt-stale-cgpt", accessToken: "at-stale" });
    const dbRow = chatgptRow({
      refreshToken: "rt-db-newer-cgpt",
      accessToken: "at-db",
      lastRefreshAt: "2026-06-01T00:00:00.000Z",
    });
    db.getProviderConnectionById.mockResolvedValue(dbRow);
    let seenBody = null;
    global.fetch = vi.fn(async (_url, init) => {
      seenBody = Object.fromEntries(new URLSearchParams(String(init.body)).entries());
      return tokenResponse({
        access_token: "at-after-adopt",
        refresh_token: "rt-after-adopt-cgpt",
        expires_in: 3600,
        scope: "openid",
      });
    });
    const { refreshChatGPTAndPersist } = await import("../../src/sse/services/tokenRefresh.js");
    const result = await refreshChatGPTAndPersist(snapshot);
    expect(result.success).toBe(true);
    expect(seenBody.refresh_token).toBe("rt-db-newer-cgpt");
    expect(seenBody.client_id).toBe(CLIENT_ID);
    expect(seenBody.resource).toBe("https://api.openai.com/v1");
    expect(result.credentials.refreshToken).toBe("rt-after-adopt-cgpt");
    expect(result.credentials.provider).toBe("chatgpt");
    const payload = db.updateProviderConnection.mock.calls[0][1];
    expect(payload).toMatchObject({ accessToken: "at-after-adopt", refreshToken: "rt-after-adopt-cgpt", expiresIn: 3600 });
    expect(payload.providerSpecificData.clientId).toBe(CLIENT_ID);
    expect(payload.providerSpecificData.authMethod).toBe("chatgpt-token-sharing");
    expect(payload.providerSpecificData.scopes).toEqual(["openid"]);
    expect(payload.providerSpecificData.reauthRequired).toBeUndefined();
    expect(payload.expectedLastRefreshAt).toBe(dbRow.lastRefreshAt);
  });

  it("persistChatGPTCredentials marks reauthRequired on permanent refresh failure", async () => {
    const row = chatgptRow({ refreshToken: "rt-perm-cgpt" });
    db.getProviderConnectionById.mockResolvedValue(row);
    const { persistChatGPTCredentials } = await import("../../src/sse/services/tokenRefresh.js");
    const result = await persistChatGPTCredentials(row.id, { error: "unrecoverable_refresh_error", code: "invalid_grant" }, row, { expectedLastRefreshAt: row.lastRefreshAt });
    expect(result.success).toBe(false);
    expect(result.permanent).toBe(true);
    expect(result.code).toBe("invalid_grant");
    expect(result.credentials.provider).toBe("chatgpt");
    const payload = db.updateProviderConnection.mock.calls[0][1];
    expect(payload.providerSpecificData.reauthRequired).toBe(true);
    expect(payload.providerSpecificData.clientId).toBe(CLIENT_ID);
  });

  it("does not overwrite a newer generation installed while its refresh was in flight", async () => {
    const g0Row = chatgptRow({ refreshToken: "rt-g0-cgpt", accessToken: "at-g0" });
    const g1Row = chatgptRow({
      refreshToken: "rt-g1-cgpt",
      accessToken: "at-g1",
      lastRefreshAt: "2026-06-01T00:00:00.000Z",
    });
    const holder = { row: g0Row };
    db.getProviderConnectionById.mockImplementation(async () => holder.row);
    db.updateProviderConnection.mockImplementation(async (id, payload) => {
      if (payload.expectedLastRefreshAt !== undefined && payload.expectedLastRefreshAt !== holder.row.lastRefreshAt) return null;
      holder.row = {
        ...holder.row,
        ...(payload.accessToken ? { accessToken: payload.accessToken } : {}),
        ...(payload.refreshToken ? { refreshToken: payload.refreshToken } : {}),
        ...(payload.expiresAt ? { expiresAt: payload.expiresAt } : {}),
        ...(payload.expiresIn ? { expiresIn: payload.expiresIn } : {}),
        ...(payload.lastRefreshAt ? { lastRefreshAt: payload.lastRefreshAt } : {}),
        providerSpecificData: { ...holder.row.providerSpecificData, ...(payload.providerSpecificData || {}) },
      };
      return holder.row;
    });
    const calls = [];
    const pending = new Map();
    global.fetch = vi.fn((_url, init) => {
      const body = Object.fromEntries(new URLSearchParams(String(init.body)).entries());
      calls.push(body);
      return new Promise((resolve) => {
        pending.set(body.refresh_token, resolve);
      });
    });
    const { refreshChatGPTAndPersist } = await import("../../src/sse/services/tokenRefresh.js");
    const g0Promise = refreshChatGPTAndPersist(g0Row);
    await vi.waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0].refresh_token).toBe("rt-g0-cgpt");
    holder.row = g1Row;
    const g1Promise = refreshChatGPTAndPersist(g1Row);
    await vi.waitFor(() => expect(calls).toHaveLength(2));
    expect(calls[1].refresh_token).toBe("rt-g1-cgpt");
    pending.get("rt-g1-cgpt")(tokenResponse({ access_token: "at-g1-refreshed", refresh_token: "rt-g1-refreshed-cgpt", expires_in: 3600 }));
    pending.delete("rt-g1-cgpt");
    const g1Result = await g1Promise;
    expect(g1Result.success).toBe(true);
    expect(holder.row.refreshToken).toBe("rt-g1-refreshed-cgpt");
    pending.get("rt-g0-cgpt")(tokenResponse({ access_token: "at-g0-refreshed", refresh_token: "rt-g0-refreshed-cgpt", expires_in: 3600 }));
    pending.delete("rt-g0-cgpt");
    const g0Result = await g0Promise;
    expect(g0Result.adopted).toBe(true);
    expect(g0Result.credentials.accessToken).toBe("at-g1-refreshed");
    expect(g0Result.credentials.refreshToken).toBe("rt-g1-refreshed-cgpt");
    expect(holder.row.accessToken).toBe("at-g1-refreshed");
    expect(holder.row.refreshToken).toBe("rt-g1-refreshed-cgpt");
    expect(db.updateProviderConnection.mock.calls.some((c) => c[1]?.refreshToken === "rt-g0-refreshed-cgpt")).toBe(false);
  });
});

describe("background selection for chatgpt", () => {
  it("includes healthy chatgpt rows and skips reauthRequired chatgpt rows", async () => {
    const NOW = Date.parse("2026-08-01T12:00:00.000Z");
    const healthy = {
      id: "cgpt-healthy",
      provider: "chatgpt",
      authType: "oauth",
      refreshToken: "rt-healthy",
      expiresAt: new Date(NOW + 10 * 60 * 1000).toISOString(),
      providerSpecificData: { clientId: CLIENT_ID, authMethod: "chatgpt-token-sharing", scopes: ["openid"] },
    };
    const reauth = {
      ...healthy,
      id: "cgpt-reauth",
      refreshToken: "rt-reauth",
      providerSpecificData: { ...healthy.providerSpecificData, reauthRequired: true },
    };
    const farFuture = {
      ...healthy,
      id: "cgpt-far",
      refreshToken: "rt-far",
      expiresAt: new Date(NOW + 2 * 60 * 60 * 1000).toISOString(),
    };
    const { selectConnectionsNeedingRefresh } = await import("../../src/sse/services/backgroundTokenRefresh.js");
    const list = selectConnectionsNeedingRefresh([healthy, reauth, farFuture], NOW);
    expect(list.map((c) => c.id)).toEqual(["cgpt-healthy"]);
  });
});
