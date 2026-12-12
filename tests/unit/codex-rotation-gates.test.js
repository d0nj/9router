import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.setConfig({ testTimeout: 30000 });

const events = vi.hoisted(() => ({ list: [] }));
const db = vi.hoisted(() => ({
  getProviderConnections: vi.fn(),
  getProviderConnectionById: vi.fn(),
  updateProviderConnection: vi.fn(),
  getCombos: vi.fn(async () => []),
  getCustomModels: vi.fn(async () => []),
  getModelAliases: vi.fn(async () => ({})),
  getSettings: vi.fn(async () => ({ requireApiKey: false, providerThinking: {} })),
}));
const authMocks = vi.hoisted(() => ({
  getProviderCredentials: vi.fn(),
  markAccountUnavailable: vi.fn(async () => ({ shouldFallback: false })),
}));
const chatExecutor = vi.hoisted(() => ({ execute: vi.fn(), refreshCredentials: vi.fn(), noAuth: false }));
const translatorExecutor = vi.hoisted(() => ({ execute: vi.fn(), refreshCredentials: vi.fn(), noAuth: false }));
const sttCoreMock = vi.hoisted(() => ({ fn: vi.fn() }));
const streamingHandlerMock = vi.hoisted(() => ({
  handleStreamingResponse: vi.fn(async () => ({ success: true })),
  buildOnStreamComplete: vi.fn(() => ({ onStreamComplete: vi.fn(), streamDetailId: undefined })),
}));

vi.mock("@/lib/localDb", () => db);
vi.mock("../../src/lib/localDb.js", () => db);
vi.mock("@/models", () => ({
  getProviderConnectionById: db.getProviderConnectionById,
  updateProviderConnection: db.updateProviderConnection,
  getModelAliases: db.getModelAliases,
  getCustomModels: db.getCustomModels,
}));
vi.mock("@/lib/disabledModelsDb", () => ({ getDisabledModels: vi.fn(async () => ({})) }));
vi.mock("next/server", () => ({
  NextResponse: {
    json(body, init = {}) {
      return Response.json(body, { status: init.status || 200 });
    },
  },
}));
vi.mock("open-sse/index.js", () => ({ getExecutor: vi.fn(() => translatorExecutor) }));
vi.mock("../../open-sse/executors/index.js", () => ({ getExecutor: vi.fn(() => chatExecutor) }));
vi.mock("@/lib/network/connectionProxy", () => ({
  resolveConnectionProxyConfig: vi.fn(async () => ({
    connectionProxyEnabled: false,
    connectionProxyUrl: "",
    connectionNoProxy: "",
    vercelRelayUrl: "",
    strictProxy: true,
  })),
  pickProxyPoolId: vi.fn(),
}));
vi.mock("@/sse/services/auth.js", () => ({
  getProviderCredentials: authMocks.getProviderCredentials,
  markAccountUnavailable: authMocks.markAccountUnavailable,
  clearAccountError: vi.fn(async () => {}),
  extractApiKey: () => null,
  isValidApiKey: vi.fn(async () => true),
  releaseRateLimitFromUsage: vi.fn(async () => false),
}));
vi.mock("@/sse/services/model.js", () => ({
  getModelInfo: vi.fn(async (modelStr) => (String(modelStr).includes("transcribe")
    ? { provider: "codex", model: "transcribe" }
    : String(modelStr).includes("chatgpt")
      ? { provider: "chatgpt", model: "gpt-6.2-sol" }
      : { provider: "codex", model: "gpt-test" })),
  getComboModels: vi.fn(async () => null),
}));
vi.mock("@/sse/services/keyAccess.js", () => ({
  getKeyAccessContext: vi.fn(async () => ({})),
  enforceKeyAccess: vi.fn(async () => null),
  enforceKeyAccessResolved: vi.fn(async () => null),
  filterAdapterModels: vi.fn(async (_ctx, models) => models),
  filterModelsListForKey: vi.fn(async (_ctx, list) => list),
}));
vi.mock("@/sse/services/antigravityQuota.js", () => ({
  handleAntigravityQuotaError: vi.fn(),
  clearAntigravityStrikes: vi.fn(),
  getAntigravityQuotaModel: () => null,
  getAntigravityQuotaCache: () => null,
  getAntigravityModelQuota: () => null,
}));
vi.mock("open-sse/services/projectId.js", () => ({
  getProjectIdForConnection: vi.fn(async () => null),
  invalidateProjectId: vi.fn(),
  removeConnection: vi.fn(),
}));
vi.mock("open-sse/services/combo.js", () => ({
  handleComboChat: vi.fn(),
  handleFusionChat: vi.fn(),
  detectRequiredCapabilities: () => new Set(),
}));
vi.mock("@/sse/services/capacityAdapter.js", () => ({
  augmentModelsWithCapacityAdapter: (models) => models,
  withCapacityAdapterStripping: (fn) => fn,
  getActiveAdapterStrategy: () => "fallback",
}));
vi.mock("@/sse/services/systemoneRouter.js", () => ({ resolveSmartChoice: vi.fn() }));
vi.mock("open-sse/handlers/sttCore.js", () => ({ handleSttCore: sttCoreMock.fn }));
vi.mock("../../open-sse/services/tokenRefresh.js", async (importOriginal) => {
  const orig = await importOriginal();
  return {
    ...orig,
    refreshWithRetry: async (fn, attempts = 3) => {
      let last = null;
      for (let i = 0; i < attempts; i++) {
        last = await fn();
        if (last?.accessToken || last?.copilotToken || last?.error) return last;
      }
      return last;
    },
  };
});
vi.mock("../../open-sse/utils/requestLogger.js", () => ({
  createRequestLogger: vi.fn(async () => ({
    logClientRawRequest: vi.fn(),
    logRawRequest: vi.fn(),
    logTargetRequest: vi.fn(),
    logError: vi.fn(),
  })),
}));
vi.mock("../../open-sse/utils/clientDetector.js", () => ({
  detectClientTool: vi.fn(() => null),
  isNativePassthrough: vi.fn(() => false),
}));
vi.mock("../../open-sse/utils/bypassHandler.js", () => ({ handleBypassRequest: vi.fn(() => null) }));
vi.mock("../../open-sse/utils/streamHandler.js", () => ({
  createStreamController: vi.fn(() => ({ signal: undefined, handleComplete: vi.fn(), handleError: vi.fn() })),
}));
vi.mock("../../open-sse/translator/index.js", () => ({
  translateRequest: (_src, _tgt, model, body) => ({ ...body, model }),
  initTranslators: vi.fn(async () => {}),
}));
vi.mock("../../open-sse/translator/formats/claude.js", () => ({
  normalizeClaudePassthrough: vi.fn(),
  anchorClaudeCache: vi.fn(),
}));
vi.mock("../../open-sse/utils/toolDeduper.js", () => ({
  dedupeTools: vi.fn((tools) => ({ tools: tools || [], stripped: [] })),
}));
vi.mock("../../open-sse/rtk/caveman.js", () => ({ injectCaveman: vi.fn(() => false) }));
vi.mock("../../open-sse/rtk/ponytail.js", () => ({ injectPonytail: vi.fn(() => false) }));
vi.mock("../../open-sse/rtk/customPrompt.js", () => ({ injectCustomPrompt: vi.fn(() => false) }));
vi.mock("../../open-sse/rtk/index.js", () => ({
  compressMessages: vi.fn(() => null),
  formatRtkLog: vi.fn(() => ""),
}));
vi.mock("../../open-sse/rtk/headroom.js", () => ({
  compressWithHeadroom: vi.fn(async () => null),
  formatHeadroomLog: vi.fn(() => ""),
  formatHeadroomSizeLog: vi.fn(() => ""),
  isHeadroomPhantomSavings: vi.fn(() => false),
}));
vi.mock("../../open-sse/rtk/pxpipe.js", () => ({
  compressWithPxpipe: vi.fn(async () => ({ body: null, summary: null })),
}));
vi.mock("../../open-sse/translator/concerns/modality.js", () => ({
  stripUnsupportedModalities: vi.fn(() => false),
}));
vi.mock("../../open-sse/translator/concerns/prefetch.js", () => ({
  prefetchRemoteImages: vi.fn(async () => 0),
}));
vi.mock("../../open-sse/translator/concerns/thinkingUnified.js", () => ({
  applyThinking: vi.fn(),
  extractThinking: () => null,
  stripThinkingSuffix: (m) => m,
  withProviderThinking: (b) => b,
  shouldSuppressHydrogenThoughts: () => false,
}));
vi.mock("../../open-sse/translator/concerns/systemPrompt.js", () => ({
  applyReaAllow: vi.fn(() => false),
}));
vi.mock("../../open-sse/handlers/chatCore/requestDetail.js", () => ({
  buildRequestDetail: vi.fn((d) => d),
  extractRequestConfig: vi.fn((body, stream) => ({ body, stream })),
}));
vi.mock("../../open-sse/handlers/chatCore/sseToJsonHandler.js", () => ({
  handleForcedSSEToJson: vi.fn(async () => null),
}));
vi.mock("../../open-sse/handlers/chatCore/nonStreamingHandler.js", () => ({
  handleNonStreamingResponse: vi.fn(async () => ({ success: true })),
}));
vi.mock("../../open-sse/handlers/chatCore/streamingHandler.js", () => ({
  handleStreamingResponse: streamingHandlerMock.handleStreamingResponse,
  buildOnStreamComplete: streamingHandlerMock.buildOnStreamComplete,
}));
vi.mock("../../open-sse/utils/proxyFetch.js", () => ({
  proxyAwareFetch: vi.fn(async (url, options) => global.fetch(url, options)),
  default: vi.fn(async (url, options) => global.fetch(url, options)),
}));
vi.mock("../../open-sse/utils/opencodeFingerprint.js", () => ({
  takeRenamedToolNames: vi.fn(() => new Map()),
}));
vi.mock("../../open-sse/utils/sessionManager.js", () => ({
  resolveSessionId: () => "session-test",
  resolveSessionIdentity: () => ({ sessionId: "session-test" }),
}));
vi.mock("@/lib/usageDb.js", () => ({
  trackPendingRequest: vi.fn(),
  appendRequestLog: vi.fn(async () => {}),
  saveRequestDetail: vi.fn(async () => {}),
}));

const originalFetch = global.fetch;

function codexRow(overrides = {}) {
  return {
    id: "conn-codex-1",
    provider: "codex",
    authType: "oauth",
    isActive: true,
    accessToken: "at-old",
    refreshToken: "rt-old",
    expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    expiresIn: 3600,
    lastRefreshAt: "2026-01-01T00:00:00.000Z",
    providerSpecificData: {
      authMethod: "codex-legacy",
      workspaceId: "ws-1",
      chatgptAccountId: "ws-1",
    },
    ...overrides,
  };
}

function tokenResponse({ access = "at-new", refresh = "rt-new", expiresIn = 3600 } = {}) {
  return {
    ok: true,
    status: 200,
    json: async () => ({ access_token: access, refresh_token: refresh, id_token: "id-" + refresh, expires_in: expiresIn }),
    text: async () => "",
  };
}

function errorResponseMock(status, body = { error: "invalid_grant" }) {
  return { ok: false, status, json: async () => body, text: async () => JSON.stringify(body) };
}

function modelsResponse(slug = "gpt-test") {
  return {
    ok: true,
    status: 200,
    json: async () => ({ models: [{ slug, display_name: slug, visibility: "list", supported_in_api: true }] }),
    text: async () => "",
  };
}

function sequentialModelsFetch({ slug = "gpt-test", refresh = "rt-new", access = "at-new" } = {}) {
  let modelsCalls = 0;
  return vi.fn(async (url) => {
    const target = String(url);
    if (target.includes("auth.openai.com")) {
      events.list.push("fetch:token");
      return tokenResponse({ access, refresh });
    }
    events.list.push("fetch:models");
    modelsCalls++;
    if (modelsCalls === 1) return errorResponseMock(401, { error: { message: "unauthorized" } });
    return modelsResponse(slug);
  });
}

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  events.list.length = 0;
  db.getSettings.mockResolvedValue({ requireApiKey: false, providerThinking: {} });
  db.getCombos.mockResolvedValue([]);
  db.getCustomModels.mockResolvedValue([]);
  db.getModelAliases.mockResolvedValue({});
  db.updateProviderConnection.mockImplementation(async (id, payload) => {
    events.list.push("update");
    return { id, ...payload };
  });
  authMocks.markAccountUnavailable.mockResolvedValue({ shouldFallback: false });
  streamingHandlerMock.handleStreamingResponse.mockImplementation(async () => ({ success: true }));
  global.fetch = originalFetch;
});

afterEach(() => {
  global.fetch = originalFetch;
});

describe("refreshCodexAndPersist helper", () => {
  it("persists the full rotation before returning success", async () => {
    const row = codexRow({ refreshToken: "rt-persist-1" });
    db.getProviderConnectionById.mockResolvedValue(row);
    global.fetch = sequentialModelsFetch({ refresh: "rt-persist-2" });
    const { refreshCodexAndPersist } = await import("../../src/sse/services/tokenRefresh.js");
    const result = await refreshCodexAndPersist(row);
    expect(result.success).toBe(true);
    expect(result.persisted).toBe(true);
    expect(result.credentials.accessToken).toBe("at-new");
    expect(result.credentials.refreshToken).toBe("rt-persist-2");
    const payload = db.updateProviderConnection.mock.calls[0][1];
    expect(payload).toMatchObject({ accessToken: "at-new", refreshToken: "rt-persist-2", expiresIn: 3600 });
    expect(payload.lastRefreshAt).toBeTruthy();
    expect(Date.parse(payload.lastRefreshAt)).toBeGreaterThan(Date.parse(row.lastRefreshAt));
    expect(payload.expiresAt).toBeTruthy();
    expect(payload.providerSpecificData.clientId).toBeUndefined();
    expect(payload.providerSpecificData.authMethod).toBe("codex-legacy");
    expect(payload.providerSpecificData.scopes).toBeUndefined();
    expect(payload.providerSpecificData.reauthRequired).toBeUndefined();
    expect(payload.expectedLastRefreshAt).toBe(row.lastRefreshAt);
    expect(events.list.slice(0, 2)).toEqual(["fetch:token", "update"]);
  });

  it("adopts newer DB tokens instead of refreshing with a stale snapshot", async () => {
    const snapshot = codexRow({ refreshToken: "rt-stale", accessToken: "at-stale" });
    const dbRow = codexRow({
      refreshToken: "rt-db-newer",
      accessToken: "at-db",
      lastRefreshAt: "2026-06-01T00:00:00.000Z",
    });
    db.getProviderConnectionById.mockResolvedValue(dbRow);
    let seenBody = null;
    global.fetch = vi.fn(async (url, init) => {
      seenBody = JSON.parse(init.body);
      return tokenResponse({ refresh: "rt-after-adopt" });
    });
    const { refreshCodexAndPersist } = await import("../../src/sse/services/tokenRefresh.js");
    const result = await refreshCodexAndPersist(snapshot);
    expect(result.success).toBe(true);
    expect(seenBody.refresh_token).toBe("rt-db-newer");
    expect(seenBody.client_id).toBe("app_EMoamEEZ73f0CkXaXp7hrann");
    expect(result.credentials.refreshToken).toBe("rt-after-adopt");
  });

  it("marks reauthRequired on permanent refresh failure and does not report success", async () => {
    const row = codexRow({ refreshToken: "rt-perm-1" });
    db.getProviderConnectionById.mockResolvedValue(row);
    global.fetch = vi.fn(async () => {
      events.list.push("fetch:token");
      return errorResponseMock(400, { error: "invalid_grant" });
    });
    const { refreshCodexAndPersist } = await import("../../src/sse/services/tokenRefresh.js");
    const result = await refreshCodexAndPersist(row);
    expect(result.success).toBe(false);
    expect(result.permanent).toBe(true);
    const payload = db.updateProviderConnection.mock.calls.at(-1)[1];
    expect(payload.providerSpecificData.reauthRequired).toBe(true);
    expect(events.list).toEqual(["fetch:token", "update"]);
  });

  it("returns failure when persistence fails", async () => {
    const row = codexRow({ refreshToken: "rt-persistfail-1" });
    db.getProviderConnectionById.mockResolvedValue(row);
    db.updateProviderConnection.mockResolvedValue(null);
    global.fetch = vi.fn(async () => {
      events.list.push("fetch:token");
      return tokenResponse({ refresh: "rt-persistfail-2" });
    });
    const { refreshCodexAndPersist } = await import("../../src/sse/services/tokenRefresh.js");
    const result = await refreshCodexAndPersist(row);
    expect(result.success).toBe(false);
    expect(result.persisted).toBe(false);
    expect(result.error).toBe("persist_failed");
  });

  it("adopts a reconnect that finishes during refresh instead of overwriting it", async () => {
    const oldRow = codexRow({ refreshToken: "rt-before-reconnect" });
    const reconnectRow = codexRow({
      refreshToken: "rt-reconnect",
      accessToken: "at-reconnect",
      lastRefreshAt: "2026-06-01T00:00:00.000Z",
    });
    let currentRow = oldRow;
    db.getProviderConnectionById.mockImplementation(async () => currentRow);
    global.fetch = vi.fn(async () => {
      events.list.push("fetch:token");
      currentRow = reconnectRow;
      return tokenResponse({ refresh: "rt-stale-refresh" });
    });
    const { refreshCodexAndPersist } = await import("../../src/sse/services/tokenRefresh.js");
    const result = await refreshCodexAndPersist(oldRow);
    expect(result.success).toBe(true);
    expect(result.adopted).toBe(true);
    expect(result.credentials.accessToken).toBe("at-reconnect");
    expect(result.credentials.refreshToken).toBe("rt-reconnect");
    expect(db.updateProviderConnection).not.toHaveBeenCalled();
    expect(currentRow.refreshToken).toBe("rt-reconnect");
  });

  it("does not mark reauthRequired when a reconnect finishes during a failing refresh", async () => {
    const oldRow = codexRow({ refreshToken: "rt-before-reconnect-perm" });
    const reconnectRow = codexRow({
      refreshToken: "rt-reconnect-perm",
      accessToken: "at-reconnect-perm",
      lastRefreshAt: "2026-06-01T00:00:00.000Z",
    });
    let currentRow = oldRow;
    db.getProviderConnectionById.mockImplementation(async () => currentRow);
    global.fetch = vi.fn(async () => {
      events.list.push("fetch:token");
      currentRow = reconnectRow;
      return errorResponseMock(400, { error: "invalid_grant" });
    });
    const { refreshCodexAndPersist } = await import("../../src/sse/services/tokenRefresh.js");
    const result = await refreshCodexAndPersist(oldRow);
    expect(result.success).toBe(true);
    expect(result.permanent).toBe(false);
    expect(result.adopted).toBe(true);
    expect(result.credentials.refreshToken).toBe("rt-reconnect-perm");
    expect(db.updateProviderConnection).not.toHaveBeenCalled();
    expect(currentRow.providerSpecificData.reauthRequired).toBeUndefined();
  });

  it("adopts the newer row when the DB generation guard rejects the write", async () => {
    const oldRow = codexRow({ refreshToken: "rt-guard-old" });
    const reconnectRow = codexRow({
      refreshToken: "rt-guard-reconnect",
      accessToken: "at-guard-reconnect",
      lastRefreshAt: "2026-06-01T00:00:00.000Z",
    });
    let currentRow = oldRow;
    db.getProviderConnectionById.mockImplementation(async () => currentRow);
    db.updateProviderConnection.mockImplementation(async () => {
      events.list.push("update");
      currentRow = reconnectRow;
      return null;
    });
    global.fetch = vi.fn(async () => {
      events.list.push("fetch:token");
      return tokenResponse({ refresh: "rt-guard-new" });
    });
    const { refreshCodexAndPersist } = await import("../../src/sse/services/tokenRefresh.js");
    const result = await refreshCodexAndPersist(oldRow);
    expect(result.success).toBe(true);
    expect(result.adopted).toBe(true);
    expect(result.credentials.accessToken).toBe("at-guard-reconnect");
    expect(result.credentials.refreshToken).toBe("rt-guard-reconnect");
    expect(db.updateProviderConnection).toHaveBeenCalledTimes(1);
    expect(db.updateProviderConnection.mock.calls[0][1].expectedLastRefreshAt).toBe(oldRow.lastRefreshAt);
    expect(db.updateProviderConnection.mock.calls[0][1].accessToken).toBe("at-new");
  });

  it("refreshes legacy connections with the legacy grant and persists rotated tokens", async () => {
    const row = codexRow({ refreshToken: "rt-legacy-1", providerSpecificData: { authMethod: "codex-legacy", workspaceId: "ws-1", chatgptAccountId: "ws-1" } });
    db.getProviderConnectionById.mockResolvedValue(row);
    let seen;
    global.fetch = vi.fn(async (url, init) => {
      seen = { url: String(url), init };
      events.list.push("fetch:token");
      return { ok: true, status: 200, json: async () => ({ access_token: "at-legacy-new", refresh_token: "rt-legacy-new", id_token: "id-legacy-new", expires_in: 3600 }), text: async () => "" };
    });
    const { refreshCodexAndPersist } = await import("../../src/sse/services/tokenRefresh.js");
    const result = await refreshCodexAndPersist(row);
    expect(result.success).toBe(true);
    expect(result.persisted).toBe(true);
    expect(seen.url).toBe("https://auth.openai.com/oauth/token");
    expect(JSON.parse(seen.init.body)).toEqual({ client_id: "app_EMoamEEZ73f0CkXaXp7hrann", grant_type: "refresh_token", refresh_token: "rt-legacy-1", refresh_reason: "proactive_expiry" });
    const payload = db.updateProviderConnection.mock.calls.at(-1)[1];
    expect(payload).toMatchObject({ accessToken: "at-legacy-new", refreshToken: "rt-legacy-new", idToken: "id-legacy-new" });
    expect(payload.providerSpecificData.clientId).toBeUndefined();
    expect(payload.providerSpecificData.workspaceId).toBe("ws-1");
    expect(result.credentials.idToken).toBe("id-legacy-new");
  });
});

describe("overlapping codex generations", () => {
  function deferredTokenFetch() {
    const calls = [];
    const pending = new Map();
    const fetchMock = vi.fn((url, init) => {
      const body = JSON.parse(init.body);
      calls.push(body);
      events.list.push("fetch:token");
      return new Promise((resolve) => {
        pending.set(body.refresh_token, resolve);
      });
    });
    return {
      calls,
      fetchMock,
      resolve(token, response) {
        const resolvePending = pending.get(token);
        if (!resolvePending) throw new Error("no pending refresh for token");
        pending.delete(token);
        resolvePending(response);
      },
    };
  }

  function installMutableDb(holder) {
    db.getProviderConnectionById.mockImplementation(async () => holder.row);
    db.updateProviderConnection.mockImplementation(async (id, payload) => {
      events.list.push("update");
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
  }

  it("does not join the G0 refresh after reconnect installs G1 and never overwrites G1", async () => {
    const g0Row = codexRow({ refreshToken: "rt-g0-overlap", accessToken: "at-g0" });
    const g1Row = codexRow({
      refreshToken: "rt-g1-overlap",
      accessToken: "at-g1",
      lastRefreshAt: "2026-06-01T00:00:00.000Z",
    });
    const holder = { row: g0Row };
    installMutableDb(holder);
    const deferred = deferredTokenFetch();
    global.fetch = deferred.fetchMock;
    const { refreshCodexAndPersist } = await import("../../src/sse/services/tokenRefresh.js");
    const g0Promise = refreshCodexAndPersist(g0Row);
    await vi.waitFor(() => expect(deferred.calls).toHaveLength(1));
    expect(deferred.calls[0].refresh_token).toBe("rt-g0-overlap");
    holder.row = g1Row;
    const g1Promise = refreshCodexAndPersist(g1Row);
    await vi.waitFor(() => expect(deferred.calls).toHaveLength(2));
    expect(deferred.calls[1].refresh_token).toBe("rt-g1-overlap");
    deferred.resolve("rt-g1-overlap", tokenResponse({ access: "at-g1-refreshed", refresh: "rt-g1-refreshed" }));
    const g1Result = await g1Promise;
    expect(g1Result.success).toBe(true);
    expect(g1Result.persisted).toBe(true);
    expect(holder.row.refreshToken).toBe("rt-g1-refreshed");
    deferred.resolve("rt-g0-overlap", tokenResponse({ access: "at-g0-refreshed", refresh: "rt-g0-refreshed" }));
    const g0Result = await g0Promise;
    expect(g0Result.adopted).toBe(true);
    expect(g0Result.credentials.accessToken).toBe("at-g1-refreshed");
    expect(g0Result.credentials.refreshToken).toBe("rt-g1-refreshed");
    expect(holder.row.accessToken).toBe("at-g1-refreshed");
    expect(holder.row.refreshToken).toBe("rt-g1-refreshed");
    expect(db.updateProviderConnection.mock.calls.some((c) => c[1]?.refreshToken === "rt-g0-refreshed")).toBe(false);
    expect(deferred.calls.map((c) => c.refresh_token)).toEqual(["rt-g0-overlap", "rt-g1-overlap"]);
  });

  it("does not mark G1 reauthRequired when the overlapping G0 refresh fails invalid_grant", async () => {
    const g0Row = codexRow({ refreshToken: "rt-g0-perm-overlap", accessToken: "at-g0-perm" });
    const g1Row = codexRow({
      refreshToken: "rt-g1-perm-overlap",
      accessToken: "at-g1-perm",
      lastRefreshAt: "2026-06-01T00:00:00.000Z",
    });
    const holder = { row: g0Row };
    installMutableDb(holder);
    const deferred = deferredTokenFetch();
    global.fetch = deferred.fetchMock;
    const { refreshCodexAndPersist } = await import("../../src/sse/services/tokenRefresh.js");
    const g0Promise = refreshCodexAndPersist(g0Row);
    await vi.waitFor(() => expect(deferred.calls).toHaveLength(1));
    expect(deferred.calls[0].refresh_token).toBe("rt-g0-perm-overlap");
    holder.row = g1Row;
    const g1Promise = refreshCodexAndPersist(g1Row);
    await vi.waitFor(() => expect(deferred.calls).toHaveLength(2));
    expect(deferred.calls[1].refresh_token).toBe("rt-g1-perm-overlap");
    deferred.resolve("rt-g1-perm-overlap", tokenResponse({ access: "at-g1-perm-refreshed", refresh: "rt-g1-perm-refreshed" }));
    const g1Result = await g1Promise;
    expect(g1Result.success).toBe(true);
    expect(holder.row.refreshToken).toBe("rt-g1-perm-refreshed");
    deferred.resolve("rt-g0-perm-overlap", errorResponseMock(400, { error: "invalid_grant" }));
    const g0Result = await g0Promise;
    expect(g0Result.adopted).toBe(true);
    expect(g0Result.credentials.refreshToken).toBe("rt-g1-perm-refreshed");
    expect(holder.row.accessToken).toBe("at-g1-perm-refreshed");
    expect(holder.row.refreshToken).toBe("rt-g1-perm-refreshed");
    expect(holder.row.providerSpecificData.reauthRequired).not.toBe(true);
    expect(db.updateProviderConnection.mock.calls.some((c) => c[1]?.providerSpecificData?.reauthRequired === true)).toBe(false);
    expect(deferred.calls.map((c) => c.refresh_token)).toEqual(["rt-g0-perm-overlap", "rt-g1-perm-overlap"]);
  });

  it("still dedupes concurrent same-generation callers to one upstream refresh", async () => {
    const row = codexRow({ refreshToken: "rt-same-gen-overlap", accessToken: "at-same-gen" });
    db.getProviderConnectionById.mockResolvedValue(row);
    const deferred = deferredTokenFetch();
    global.fetch = deferred.fetchMock;
    const { refreshCodexAndPersist } = await import("../../src/sse/services/tokenRefresh.js");
    const firstPromise = refreshCodexAndPersist(row);
    const secondPromise = refreshCodexAndPersist(row);
    await vi.waitFor(() => expect(deferred.calls).toHaveLength(1));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(deferred.calls).toHaveLength(1);
    expect(deferred.calls[0].refresh_token).toBe("rt-same-gen-overlap");
    deferred.resolve("rt-same-gen-overlap", tokenResponse({ access: "at-same-gen-refreshed", refresh: "rt-same-gen-refreshed" }));
    const [firstResult, secondResult] = await Promise.all([firstPromise, secondPromise]);
    expect(firstResult.credentials.refreshToken).toBe("rt-same-gen-refreshed");
    expect(secondResult.credentials.refreshToken).toBe("rt-same-gen-refreshed");
    expect([firstResult, secondResult].some((r) => r.success && r.persisted)).toBe(true);
    expect(deferred.calls).toHaveLength(1);
  });
});

describe("providers/[id]/models codex resolver", () => {
  it("persists before the retry fetch uses the new token", async () => {
    const row = codexRow({ refreshToken: "rt-models-1" });
    db.getProviderConnectionById.mockResolvedValue(row);
    global.fetch = sequentialModelsFetch({ refresh: "rt-models-2", slug: "gpt-models-live" });
    const { GET } = await import("../../src/app/api/providers/[id]/models/route.js");
    const res = await GET(new Request("http://localhost/api/providers/conn-codex-1/models"), {
      params: Promise.resolve({ id: row.id }),
    });
    const body = await res.json();
    expect(body.models.some((m) => (m.id || "").includes("gpt-models-live"))).toBe(true);
    const updateIdx = events.list.indexOf("update");
    const secondModelsIdx = events.list.lastIndexOf("fetch:models");
    expect(updateIdx).toBeGreaterThanOrEqual(0);
    expect(updateIdx).toBeLessThan(secondModelsIdx);
    expect(db.updateProviderConnection.mock.calls[0][1].lastRefreshAt).toBeTruthy();
  });

  it("fetches the live legacy catalog for legacy connections after refresh", async () => {
    const row = codexRow({ refreshToken: "rt-legacy-models-1", providerSpecificData: { authMethod: "codex-legacy", workspaceId: "ws-1" } });
    db.getProviderConnectionById.mockResolvedValue(row);
    global.fetch = sequentialModelsFetch({ refresh: "rt-legacy-models-2", slug: "gpt-legacy-live" });
    const { GET } = await import("../../src/app/api/providers/[id]/models/route.js");
    const res = await GET(new Request("http://localhost/api/providers/conn-codex-1/models"), {
      params: Promise.resolve({ id: row.id }),
    });
    const body = await res.json();
    expect(body.models.some((m) => (m.id || "").includes("gpt-legacy-live"))).toBe(true);
    const updateIdx = events.list.indexOf("update");
    const secondModelsIdx = events.list.lastIndexOf("fetch:models");
    expect(updateIdx).toBeGreaterThanOrEqual(0);
    expect(updateIdx).toBeLessThan(secondModelsIdx);
  });

  it("aborts the retry fetch and surfaces the error when persistence fails", async () => {
    const row = codexRow({ refreshToken: "rt-models-fail-1" });
    db.getProviderConnectionById.mockResolvedValue(row);
    db.updateProviderConnection.mockResolvedValue(null);
    global.fetch = sequentialModelsFetch({ refresh: "rt-models-fail-2" });
    const { GET } = await import("../../src/app/api/providers/[id]/models/route.js");
    const res = await GET(new Request("http://localhost/api/providers/conn-codex-1/models"), {
      params: Promise.resolve({ id: row.id }),
    });
    const body = await res.json();
    expect(body.warning).toContain("persist_failed");
    expect(events.list.filter((e) => e === "fetch:models")).toHaveLength(1);
  });
});

describe("/v1/models codex resolver refresh-on-401", () => {
  it("refreshes, persists, then refetches models", async () => {
    const row = codexRow({ refreshToken: "rt-v1models-1" });
    db.getProviderConnections.mockResolvedValue([row]);
    db.getProviderConnectionById.mockResolvedValue(row);
    global.fetch = sequentialModelsFetch({ refresh: "rt-v1models-2", slug: "gpt-v1-live" });
    const { buildModelsList } = await import("../../src/app/api/v1/models/route.js");
    const models = await buildModelsList(["llm"]);
    expect(models.some((m) => m.id.includes("gpt-v1-live"))).toBe(true);
    const updateIdx = events.list.indexOf("update");
    const secondModelsIdx = events.list.lastIndexOf("fetch:models");
    expect(updateIdx).toBeGreaterThanOrEqual(0);
    expect(updateIdx).toBeLessThan(secondModelsIdx);
  });
});

describe("provider test codex probe", () => {
  it("persists refreshed tokens before retrying the probe", async () => {
    const row = codexRow({ refreshToken: "rt-test-1" });
    db.getProviderConnectionById.mockResolvedValue(row);
    global.fetch = sequentialModelsFetch({ refresh: "rt-test-2" });
    const { testSingleConnection } = await import("../../src/app/api/providers/[id]/test/testUtils.js");
    const result = await testSingleConnection(row.id);
    expect(result.valid).toBe(true);
    const updateIdx = events.list.indexOf("update");
    const secondModelsIdx = events.list.lastIndexOf("fetch:models");
    expect(updateIdx).toBeGreaterThanOrEqual(0);
    expect(updateIdx).toBeLessThan(secondModelsIdx);
    const credentialWrites = db.updateProviderConnection.mock.calls.filter((c) => c[1]?.accessToken || c[1]?.refreshToken);
    expect(credentialWrites).toHaveLength(1);
    expect(credentialWrites[0][1]).toMatchObject({ accessToken: "at-new", refreshToken: "rt-test-2" });
    const healthWrites = db.updateProviderConnection.mock.calls.filter((c) => !c[1]?.accessToken && !c[1]?.refreshToken);
    expect(healthWrites).toHaveLength(1);
    expect(healthWrites[0][1]).toMatchObject({ testStatus: "active" });
    expect(healthWrites[0][1]).not.toHaveProperty("accessToken");
    expect(healthWrites[0][1]).not.toHaveProperty("refreshToken");
    expect(healthWrites[0][1]).not.toHaveProperty("lastRefreshAt");
  });

  it("marks reauthRequired and returns auth-required error on permanent failure without a second probe", async () => {
    const row = codexRow({ refreshToken: "rt-test-perm-1" });
    db.getProviderConnectionById.mockResolvedValue(row);
    let modelsCalls = 0;
    global.fetch = vi.fn(async (url) => {
      const target = String(url);
      if (target.includes("auth.openai.com")) {
        events.list.push("fetch:token");
        return errorResponseMock(400, { error: "invalid_grant" });
      }
      events.list.push("fetch:models");
      modelsCalls++;
      return errorResponseMock(401, { error: { message: "unauthorized" } });
    });
    const { testSingleConnection } = await import("../../src/app/api/providers/[id]/test/testUtils.js");
    const result = await testSingleConnection(row.id);
    expect(result.valid).toBe(false);
    expect(result.error).toMatch(/re-authentication/i);
    expect(modelsCalls).toBe(1);
    expect(db.updateProviderConnection.mock.calls.some(
      (c) => c[1]?.providerSpecificData?.reauthRequired === true,
    )).toBe(true);
  });
});

describe("codex usage endpoint old-row gates", () => {
  it("usage route returns unavailable for old sharing rows with zero upstream fetch", async () => {
    db.getProviderConnectionById.mockResolvedValue(codexRow({ providerSpecificData: { clientId: "oaiapp_test", authMethod: "chatgpt-token-sharing" } }));
    global.fetch = vi.fn();
    const { GET } = await import("../../src/app/api/usage/[connectionId]/route.js");
    const res = await GET(new Request("http://localhost/api/usage/conn-codex-1"), {
      params: Promise.resolve({ connectionId: "conn-codex-1" }),
    });
    const body = await res.json();
    expect(body).toEqual({ message: "Codex usage unavailable; reconnect this connection" });
    expect(global.fetch).not.toHaveBeenCalled();
    expect(db.updateProviderConnection).not.toHaveBeenCalled();
  });

  it("usage route does not apply the sharing gate to legacy connections", async () => {
    db.getProviderConnectionById.mockResolvedValue(codexRow({
      authType: "access_token",
      providerSpecificData: { workspaceId: "ws-1" },
    }));
    global.fetch = vi.fn();
    const { GET } = await import("../../src/app/api/usage/[connectionId]/route.js");
    const res = await GET(new Request("http://localhost/api/usage/conn-codex-1"), {
      params: Promise.resolve({ connectionId: "conn-codex-1" }),
    });
    const body = await res.json();
    expect(body).toEqual({ message: "Usage not available for this connection" });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it("usage route fetches wham usage for legacy oauth connections", async () => {
    chatExecutor.needsRefresh = vi.fn(() => false);
    db.getProviderConnectionById.mockResolvedValue(codexRow({
      providerSpecificData: { authMethod: "codex-legacy", workspaceId: "ws-1" },
    }));
    let seenUrl;
    global.fetch = vi.fn(async (url) => {
      seenUrl = String(url);
      return {
        ok: true,
        status: 200,
        json: async () => ({ plan_type: "plus", rate_limit: { limit_reached: false, primary_window: { used_percent: 10, reset_at: 2000000000 } }, rate_limit_reset_credits: { available_count: 2 } }),
        text: async () => "",
      };
    });
    const { GET } = await import("../../src/app/api/usage/[connectionId]/route.js");
    const res = await GET(new Request("http://localhost/api/usage/conn-codex-1"), {
      params: Promise.resolve({ connectionId: "conn-codex-1" }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.plan).toBe("plus");
    expect(body.resetCredits).toEqual({ availableCount: 2 });
    expect(seenUrl).toContain("/wham/usage");
  });

  it("reset-credits routes gate old sharing rows with zero upstream fetch", async () => {
    db.getProviderConnectionById.mockResolvedValue(codexRow({ providerSpecificData: { clientId: "oaiapp_test", authMethod: "chatgpt-token-sharing" } }));
    global.fetch = vi.fn();
    const { GET, POST } = await import("../../src/app/api/usage/[connectionId]/codex-reset-credits/route.js");
    const getRes = await GET(new Request("http://localhost/api/usage/conn-codex-1/codex-reset-credits"), {
      params: Promise.resolve({ connectionId: "conn-codex-1" }),
    });
    expect(getRes.status).toBe(501);
    expect((await getRes.json()).message).toContain("unavailable");
    const postRes = await POST(new Request("http://localhost/api/usage/conn-codex-1/codex-reset-credits", { method: "POST" }), {
      params: Promise.resolve({ connectionId: "conn-codex-1" }),
    });
    expect(postRes.status).toBe(501);
    expect(global.fetch).not.toHaveBeenCalled();
    expect(db.updateProviderConnection).not.toHaveBeenCalled();
  });
});

describe("translator/send codex selection", () => {
  function sendRequest(model = "gpt-test") {
    return new Request("http://localhost/api/translator/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: "codex", model, body: { input: [], stream: true } }),
    });
  }

  it("picks the first eligible row and skips reauth-required rows", async () => {
    db.getProviderConnections.mockResolvedValue([
      codexRow({ id: "legacy-1", accessToken: "at-legacy", providerSpecificData: { workspaceId: "ws" } }),
      codexRow({ id: "marked-1", accessToken: "at-marked", providerSpecificData: { clientId: "oaiapp_test", authMethod: "chatgpt-token-sharing", reauthRequired: true } }),
      codexRow({ id: "good-1", accessToken: "at-good" }),
    ]);
    translatorExecutor.execute.mockResolvedValue({
      response: new Response("data: hi", { status: 200, headers: { "Content-Type": "text/event-stream" } }),
    });
    const { POST } = await import("../../src/app/api/translator/send/route.js");
    const res = await POST(sendRequest("gpt-6.2-sol"));
    expect(res.status).toBe(200);
    expect(translatorExecutor.execute).toHaveBeenCalledTimes(1);
    expect(translatorExecutor.execute.mock.calls[0][0].credentials.accessToken).toBe("at-legacy");
  });

  it("does not route models outside the live legacy catalog to legacy connections", async () => {
    db.getProviderConnections.mockResolvedValue([
      codexRow({ id: "legacy-1", accessToken: "at-legacy", providerSpecificData: { authMethod: "codex-legacy", workspaceId: "ws" } }),
    ]);
    global.fetch = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ models: [{ slug: "gpt-6.2-sol", display_name: "GPT 6.2 Sol", visibility: "list", supported_in_api: true }] }),
      text: async () => "",
    }));
    const { POST } = await import("../../src/app/api/translator/send/route.js");
    const res = await POST(sendRequest("gpt-6.3-astra"));
    expect(res.status).toBe(400);
    expect(translatorExecutor.execute).not.toHaveBeenCalled();
  });

  it("uses a legacy row when only legacy and reauth-required rows exist", async () => {
    db.getProviderConnections.mockResolvedValue([
      codexRow({ id: "legacy-1", providerSpecificData: {} }),
      codexRow({ id: "marked-1", providerSpecificData: { clientId: "oaiapp_test", reauthRequired: true } }),
    ]);
    translatorExecutor.execute.mockResolvedValue({
      response: new Response("data: hi", { status: 200, headers: { "Content-Type": "text/event-stream" } }),
    });
    const { POST } = await import("../../src/app/api/translator/send/route.js");
    const res = await POST(sendRequest("gpt-6.2-sol"));
    expect(res.status).toBe(200);
    expect(translatorExecutor.execute).toHaveBeenCalledTimes(1);
  });

  it("returns 400 without calling the executor when only reauth-required rows exist", async () => {
    db.getProviderConnections.mockResolvedValue([
      codexRow({ id: "marked-1", providerSpecificData: { clientId: "oaiapp_test", reauthRequired: true } }),
    ]);
    const { POST } = await import("../../src/app/api/translator/send/route.js");
    const res = await POST(sendRequest());
    expect(res.status).toBe(400);
    expect(translatorExecutor.execute).not.toHaveBeenCalled();
  });
});

describe("CodexExecutor final guard", () => {
  it("allows legacy credentials on the legacy transport and throws for reauth-required and old sharing rows", async () => {
    const { CodexExecutor } = await import("../../open-sse/executors/codex.js");
    const { BaseExecutor } = await import("../../open-sse/executors/base.js");
    const spy = vi.spyOn(BaseExecutor.prototype, "execute").mockResolvedValue({ response: new Response("{}", { status: 200 }) });
    try {
      const executor = new CodexExecutor();
      await executor.execute({
        model: "gpt-test",
        body: { input: [] },
        stream: true,
        credentials: { accessToken: "at", providerSpecificData: { workspaceId: "ws" } },
      });
      expect(spy).toHaveBeenCalledTimes(1);
      await expect(executor.execute({
        model: "gpt-test",
        body: { input: [] },
        stream: true,
        credentials: { accessToken: "at", providerSpecificData: { clientId: "oaiapp_test", reauthRequired: true } },
      })).rejects.toThrow(/re-authentication/i);
      expect(spy).toHaveBeenCalledTimes(1);
      expect(executor.buildUrl("gpt-test", true, 0, { providerSpecificData: { workspaceId: "ws" } })).toBe("https://chatgpt.com/backend-api/codex/responses");
      expect(executor.buildUrl("gpt-test", true, 0, { providerSpecificData: { clientId: "oaiapp_test" } })).toBe("https://chatgpt.com/backend-api/codex/responses");
      const legacyHeaders = executor.buildHeaders({ accessToken: "at", connectionId: "conn-1", providerSpecificData: { workspaceId: "ws-9" } }, true, null, "gpt-test", { input: [] });
      expect(legacyHeaders.originator).toBe("codex_cli_rs");
      expect(legacyHeaders["ChatGPT-Account-ID"]).toBe("ws-9");
      expect(legacyHeaders.version).toBeUndefined();
      expect(legacyHeaders["session-id"]).toBeTruthy();
      expect(legacyHeaders["thread-id"]).toBe(legacyHeaders["session-id"]);
      expect(legacyHeaders["x-client-request-id"]).toBe(legacyHeaders["session-id"]);
      expect(legacyHeaders.session_id).toBeUndefined();
      expect(legacyHeaders["User-Agent"]).toMatch(/^codex_cli_rs\//);
      expect(() => executor.buildHeaders({ accessToken: "at", connectionId: "conn-1", providerSpecificData: { clientId: "oaiapp_test" } }, true, null, "gpt-test", { input: [] })).toThrow(/re-authentication/i);
    } finally {
      spy.mockRestore();
    }
  });
});

describe("STT sharing gate", () => {
  it("returns 501 before refresh, STT core, or account lock", async () => {
    authMocks.getProviderCredentials.mockResolvedValue({
      connectionId: "conn-codex-1",
      accessToken: "at-old",
      refreshToken: "rt-old",
      providerSpecificData: { clientId: "oaiapp_test", authMethod: "chatgpt-token-sharing" },
    });
    sttCoreMock.fn.mockResolvedValue({ success: false, status: 501, error: "unsupported" });
    const form = new FormData();
    form.set("model", "cx/transcribe");
    form.set("file", new File(["audio"], "a.wav"));
    const { handleStt } = await import("../../src/sse/handlers/stt.js");
    const res = await handleStt(new Request("http://localhost/v1/audio/transcriptions", { method: "POST", body: form }));
    expect(res.status).toBe(501);
    expect(sttCoreMock.fn).not.toHaveBeenCalled();
    expect(authMocks.markAccountUnavailable).not.toHaveBeenCalled();
  });
});

describe("compact codex pre-check", () => {
  it("returns 501 before account selection and never locks an account", async () => {
    authMocks.getProviderCredentials.mockResolvedValue({
      connectionId: "conn-codex-1",
      accessToken: "at-old",
      refreshToken: "rt-old",
      providerSpecificData: { clientId: "oaiapp_test", authMethod: "chatgpt-token-sharing" },
    });
    const { handleChat } = await import("../../src/sse/handlers/chat.js");
    const res = await handleChat(new Request("http://localhost/v1/responses/compact", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: "cx/gpt-test", _compact: true, input: [{ role: "user", content: "hi" }] }),
    }));
    expect(res.status).toBe(501);
    expect(await res.text()).toContain("Compact");
    expect(authMocks.getProviderCredentials).not.toHaveBeenCalled();
    expect(authMocks.markAccountUnavailable).not.toHaveBeenCalled();
    expect(chatExecutor.execute).not.toHaveBeenCalled();
  });
});

describe("chatCore reactive refresh gating", () => {
  const fakeLog = {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    line: vi.fn(),
    errorLine: vi.fn(),
    tagForSession: () => "tag",
    nextTag: () => "tag",
    fmtThink: () => null,
  };

  function unauthResult() {
    return {
      response: new Response(JSON.stringify({ error: { message: "unauthorized" } }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      }),
      url: "https://example.test/v1/responses",
      headers: {},
      transformedBody: {},
    };
  }

  function chatOptions(overrides = {}) {
    return {
      body: { model: "gpt-test", messages: [{ role: "user", content: "hi" }], stream: false },
      modelInfo: { provider: "codex", model: "gpt-test" },
      credentials: {
        accessToken: "at-old",
        refreshToken: "rt-old-chatcore",
        connectionId: "conn-codex-1",
        providerSpecificData: { clientId: "oaiapp_test", authMethod: "chatgpt-token-sharing" },
      },
      log: fakeLog,
      connectionId: "conn-codex-1",
      sourceFormatOverride: "openai",
      clientRawRequest: { endpoint: "/v1/chat/completions", body: {}, headers: {} },
      ...overrides,
    };
  }

  it("does not retry the executor when persistence fails", async () => {
    chatExecutor.execute.mockResolvedValueOnce(unauthResult());
    chatExecutor.execute.mockResolvedValue(unauthResult());
    chatExecutor.refreshCredentials.mockResolvedValue({
      accessToken: "at-new",
      refreshToken: "rt-new-chatcore",
      providerSpecificData: { clientId: "oaiapp_test", authMethod: "chatgpt-token-sharing" },
    });
    const onCredentialsRefreshed = vi.fn(async () => ({ success: false, persisted: false, error: "persist_failed" }));
    const { handleChatCore } = await import("../../open-sse/handlers/chatCore.js");
    const result = await handleChatCore(chatOptions({ onCredentialsRefreshed }));
    expect(result.success).toBe(false);
    expect(chatExecutor.execute).toHaveBeenCalledTimes(1);
    expect(onCredentialsRefreshed).toHaveBeenCalledTimes(1);
  });

  it("retries the executor when persistence succeeds", async () => {
    chatExecutor.execute.mockResolvedValueOnce(unauthResult());
    chatExecutor.execute.mockResolvedValue(unauthResult());
    chatExecutor.refreshCredentials.mockResolvedValue({
      accessToken: "at-new",
      refreshToken: "rt-new-chatcore-ok",
      providerSpecificData: { clientId: "oaiapp_test", authMethod: "chatgpt-token-sharing" },
    });
    const onCredentialsRefreshed = vi.fn(async () => ({
      success: true,
      persisted: true,
      credentials: { accessToken: "at-new", refreshToken: "rt-new-chatcore-ok" },
    }));
    const { handleChatCore } = await import("../../open-sse/handlers/chatCore.js");
    const result = await handleChatCore(chatOptions({ onCredentialsRefreshed }));
    expect(result.success).toBe(false);
    expect(chatExecutor.execute).toHaveBeenCalledTimes(2);
  });

  it("adopts DB credentials via the pre-refresh hook before refreshing", async () => {
    chatExecutor.execute.mockResolvedValueOnce(unauthResult());
    chatExecutor.execute.mockResolvedValue(unauthResult());
    let refreshInputToken = null;
    chatExecutor.refreshCredentials.mockImplementation(async (creds) => {
      refreshInputToken = creds.refreshToken;
      return { accessToken: "at-new", refreshToken: "rt-after-hook" };
    });
    const onBeforeCredentialsRefresh = vi.fn(async () => ({
      accessToken: "at-db",
      refreshToken: "rt-db-newer",
      lastRefreshAt: "2026-06-01T00:00:00.000Z",
    }));
    const onCredentialsRefreshed = vi.fn(async () => ({ success: true, persisted: true }));
    const { handleChatCore } = await import("../../open-sse/handlers/chatCore.js");
    await handleChatCore(chatOptions({ onBeforeCredentialsRefresh, onCredentialsRefreshed }));
    expect(onBeforeCredentialsRefresh).toHaveBeenCalledTimes(1);
    expect(refreshInputToken).toBe("rt-db-newer");
  });

  it("does not retry and propagates reauthRequired on permanent refresh failure", async () => {
    chatExecutor.execute.mockResolvedValueOnce(unauthResult());
    chatExecutor.refreshCredentials.mockResolvedValue({ error: "unrecoverable_refresh_error", code: "invalid_grant" });
    const onCredentialsRefreshed = vi.fn(async () => ({ success: false, persisted: true, permanent: true }));
    const { handleChatCore } = await import("../../open-sse/handlers/chatCore.js");
    const options = chatOptions({ onCredentialsRefreshed });
    const result = await handleChatCore(options);
    expect(result.success).toBe(false);
    expect(chatExecutor.execute).toHaveBeenCalledTimes(1);
    expect(onCredentialsRefreshed).toHaveBeenCalledWith({ providerSpecificData: { reauthRequired: true } });
    expect(options.credentials.providerSpecificData.reauthRequired).toBe(true);
  });
});

describe("chatgpt sharing-limit rotation (real ChatGPTExecutor peek)", () => {
  const createdFrame = 'event: response.created\ndata: {"type":"response.created","response":{"id":"resp_1"}}\n\n';
  const sharingLimitFrame = `event: error\ndata: ${JSON.stringify({ type: "error", error: { type: "rate_limit_error", code: "subscription_sharing_usage_limit_exceeded", message: "Subscription sharing usage limit exceeded" } })}\n\n`;
  const outputFrame = `event: response.output_text.delta\ndata: ${JSON.stringify({ type: "response.output_text.delta", delta: "second-account-ok" })}\n\n`;
  const completedFrame = 'event: response.completed\ndata: {"type":"response.completed","response":{"id":"resp_1"}}\n\n';

  function chatgptConn(connectionId, availableAccountCount) {
    return {
      connectionId,
      connectionName: connectionId,
      accessToken: `at-${connectionId}`,
      refreshToken: `rt-${connectionId}`,
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
      lastRefreshAt: "2026-01-01T00:00:00.000Z",
      availableAccountCount,
      providerSpecificData: { clientId: "oaiapp_x", authMethod: "chatgpt-token-sharing", workspaceId: "ws-1" },
    };
  }

  async function setupSharingRotation(connections) {
    const { ChatGPTExecutor } = await import("../../open-sse/executors/chatgpt.js");
    const { BaseExecutor } = await import("../../open-sse/executors/base.js");
    const realExecutor = new ChatGPTExecutor();
    const baseSpy = vi.spyOn(BaseExecutor.prototype, "execute").mockImplementation(async (args) => ({
      response: new Response(
        args.credentials.connectionId === "conn-chatgpt-1"
          ? createdFrame + sharingLimitFrame
          : createdFrame + outputFrame + completedFrame,
        { status: 200, headers: { "Content-Type": "text/event-stream" } },
      ),
    }));
    chatExecutor.execute.mockImplementation(async (args) => realExecutor.execute(args));
    chatExecutor.refreshCredentials.mockResolvedValue(null);
    authMocks.getProviderCredentials.mockImplementation(async (_provider, excludeConnectionIds) => connections.find((c) => !excludeConnectionIds.has(c.connectionId)) || null);
    db.getProviderConnectionById.mockImplementation(async (id) => connections.find((c) => c.connectionId === id) || null);
    streamingHandlerMock.handleStreamingResponse.mockImplementation(async ({ providerResponse }) => ({ success: true, response: providerResponse }));
    return baseSpy;
  }

  function chatgptRequest() {
    return new Request("http://localhost/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: "chatgpt/gpt-6.2-sol", stream: true, messages: [{ role: "user", content: "hi" }] }),
    });
  }

  it("rotates to the second account when the first returns a bootstrap sharing-limit frame", async () => {
    const connections = [chatgptConn("conn-chatgpt-1", 2), chatgptConn("conn-chatgpt-2", 2)];
    authMocks.markAccountUnavailable.mockResolvedValue({ shouldFallback: true });
    const baseSpy = await setupSharingRotation(connections);
    try {
      const { handleChat } = await import("../../src/sse/handlers/chat.js");
      const res = await handleChat(chatgptRequest());
      expect(res.status).toBe(200);
      const text = await res.text();
      expect(text).toContain("second-account-ok");
      expect(text).not.toContain("subscription_sharing_usage_limit_exceeded");
      expect(chatExecutor.execute).toHaveBeenCalledTimes(2);
      expect(baseSpy).toHaveBeenCalledTimes(2);
      expect(baseSpy.mock.calls[0][0].credentials.connectionId).toBe("conn-chatgpt-1");
      expect(baseSpy.mock.calls[1][0].credentials.connectionId).toBe("conn-chatgpt-2");
      expect(authMocks.markAccountUnavailable).toHaveBeenCalledTimes(1);
      const [markedId, markedStatus, markedError, markedProvider, markedModel] = authMocks.markAccountUnavailable.mock.calls[0];
      expect(markedId).toBe("conn-chatgpt-1");
      expect(markedStatus).toBe(429);
      expect(markedError).toContain("Subscription sharing usage limit exceeded");
      expect(markedProvider).toBe("chatgpt");
      expect(markedModel).toBe("gpt-6.2-sol");
      const secondExclude = authMocks.getProviderCredentials.mock.calls[1][1];
      expect([...secondExclude]).toContain("conn-chatgpt-1");
    } finally {
      baseSpy.mockRestore();
    }
  });

  it("surfaces 429 immediately with only the exhausted account (no loop, no same-account retry)", async () => {
    const connections = [chatgptConn("conn-chatgpt-1", 1)];
    authMocks.markAccountUnavailable.mockResolvedValue({ shouldFallback: true });
    const baseSpy = await setupSharingRotation(connections);
    try {
      const { handleChat } = await import("../../src/sse/handlers/chat.js");
      const res = await handleChat(chatgptRequest());
      expect(res.status).toBe(429);
      const text = await res.text();
      expect(text).toContain("Subscription sharing usage limit exceeded");
      expect(chatExecutor.execute).toHaveBeenCalledTimes(1);
      expect(baseSpy).toHaveBeenCalledTimes(1);
      expect(authMocks.markAccountUnavailable).toHaveBeenCalledTimes(1);
      expect(authMocks.getProviderCredentials).toHaveBeenCalledTimes(2);
    } finally {
      baseSpy.mockRestore();
    }
  });
});
