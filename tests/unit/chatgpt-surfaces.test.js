import { describe, it, expect } from "vitest";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (relativePath) => readFileSync(join(root, relativePath), "utf8").replace(/\r\n/g, "\n");

const oauthModal = read("src/shared/components/OAuthModal.js");
const providerModelsRoute = read("src/app/api/providers/[id]/models/route.js");
const v1ModelsRoute = read("src/app/api/v1/models/route.js");
const testUtils = read("src/app/api/providers/[id]/test/testUtils.js");
const translatorSendRoute = read("src/app/api/translator/send/route.js");
const providerPage = read("src/app/(dashboard)/dashboard/providers/[id]/page.js");

describe("chatgpt surfaces", () => {
  it("wires the chatgpt server-side OAuth flow in OAuthModal", () => {
    expect(oauthModal).toContain('"/api/oauth/chatgpt/authorize"');
    expect(oauthModal).toContain("chatgptServerSide: true");
    expect(oauthModal).toContain('"/api/oauth/chatgpt/exchange"');
    expect(oauthModal).toContain('"/api/oauth/chatgpt/cancel-attempt"');
    expect(oauthModal).toContain("submitChatGPTCallback");
    expect(oauthModal).toContain("? \"chatgpt\"");
    expect(oauthModal).toContain('provider !== "codex" && provider !== "chatgpt"');
    expect(oauthModal).toContain("Paste the full ChatGPT callback URL from your browser");
    expect(oauthModal).toContain("client_id: clientId");
  });

  it("resolves chatgpt models with a positive sharing check and fallback catalog", () => {
    expect(providerModelsRoute).toContain('fetchChatGPTModels, parseChatGPTModels, CHATGPT_FALLBACK_MODELS');
    expect(providerModelsRoute).toContain("refreshChatGPTAndPersist");
    expect(providerModelsRoute).toContain("!isChatGPTSharingConnection(connection) || connection.providerSpecificData?.reauthRequired === true");
    expect(providerModelsRoute).toContain("chatgpt: {");
    const codexResolver = [
      "const buildCodexModelsResolver = () => async (connection) => {",
      "  if (!connection.accessToken) {",
      '    return { error: "No valid token found", status: 401 };',
      "  }",
      "  if (isChatGPTSharingConnection(connection)) {",
      '    return { error: "Codex connection requires re-authentication", status: 401 };',
      "  }",
      "  return resolveLegacyCodexModelsForConnection(connection);",
      "};",
    ].join("\n");
    expect(providerModelsRoute).toContain(codexResolver);
  });

  it("exposes chatgpt live models in v1 models with its own eligibility helper", () => {
    expect(v1ModelsRoute).toContain("chatgpt: async (conn) => {");
    expect(v1ModelsRoute).toContain("isEligibleChatGPTConnection");
    expect(v1ModelsRoute).toContain('conn?.provider === "chatgpt" && isChatGPTSharingConnection(conn)');
    expect(v1ModelsRoute).toContain("fetchChatGPTModels");
    expect(v1ModelsRoute).toContain("refreshChatGPTAndPersist");
    expect(v1ModelsRoute).toContain("if (!isChatGPTSharingConnection(conn)) return null;");
  });

  it("probes chatgpt connections through the models endpoint in provider tests", () => {
    expect(testUtils).toContain('"https://api.openai.com/v1/models"');
    expect(testUtils).toContain('provider === "chatgpt" ||');
    expect(testUtils).toContain("refreshChatGPTAndPersist(connection)");
    expect(testUtils).toContain('connection.provider !== "codex" && connection.provider !== "chatgpt" && result.refreshed');
  });

  it("selects sharing chatgpt connections and refreshes via the persisting helper in translator send", () => {
    expect(translatorSendRoute).toContain("provider === \"chatgpt\"");
    expect(translatorSendRoute).toContain("isChatGPTSharingConnection(c) && !isReauthRequiredConnection(c)");
    const chatgptBranchStart = translatorSendRoute.indexOf('} else if (provider === "chatgpt") {');
    const genericBranchStart = translatorSendRoute.indexOf("} else {", chatgptBranchStart);
    expect(chatgptBranchStart).toBeGreaterThan(-1);
    expect(genericBranchStart).toBeGreaterThan(chatgptBranchStart);
    const chatgptBranch = translatorSendRoute.slice(chatgptBranchStart, genericBranchStart);
    expect(chatgptBranch).toContain("refreshChatGPTAndPersist(connection)");
    expect(chatgptBranch).not.toContain("persistRefreshedCredentials");
  });

  it("lists chatgpt in the live catalog providers without making it reconnect-unsupported", () => {
    const liveLine = providerPage.split("\n").find((line) => line.includes("LIVE_MODEL_CATALOG_PROVIDERS ="));
    const reconnectLine = providerPage.split("\n").find((line) => line.includes("RECONNECT_UNSUPPORTED_PROVIDERS ="));
    expect(liveLine).toContain('"chatgpt"');
    expect(reconnectLine).not.toContain("chatgpt");
  });

  it("ships a chatgpt provider icon", () => {
    const iconPath = join(root, "public/providers/chatgpt.png");
    expect(existsSync(iconPath)).toBe(true);
    expect(statSync(iconPath).size).toBeGreaterThan(0);
  });
});
