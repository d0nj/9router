import { describe, it, expect } from "vitest";
import codex from "../../open-sse/providers/registry/codex.js";
import { handleSttCore } from "../../open-sse/handlers/sttCore.js";

describe("Codex OAuth STT", () => {
  it("does not register a transcription model and returns 501 for ChatGPT sign-in connections", async () => {
    expect(codex.models.find((m) => m.id === "transcribe")).toBeUndefined();
    expect(codex.models.some((m) => m.kind === "stt")).toBe(false);
    const formData = new FormData();
    formData.set("file", new File(["audio"], "audio.wav", { type: "audio/wav" }));
    const result = await handleSttCore({ provider: "codex", model: "transcribe", formData, credentials: { accessToken: "test-token", authType: "oauth", providerSpecificData: { authMethod: "chatgpt-token-sharing" } }, sttConfig: codex.sttConfig });
    expect(result.status).toBe(501);
    expect(result.success).toBe(false);
    expect(result.error).toContain("not available for ChatGPT sign-in");
  });
  it("rejects API keys rather than sending them as ChatGPT OAuth", async () => {
    const formData = new FormData();
    formData.set("file", new File(["audio"], "audio.wav", { type: "audio/wav" }));
    const result = await handleSttCore({ provider: "codex", model: "transcribe", formData, credentials: { apiKey: "test-key" }, sttConfig: codex.sttConfig });
    expect(result.status).toBe(401);
    expect(result.error).toContain("OAuth");
  });
});
