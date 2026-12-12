import crypto from "crypto";
import { makeKv } from "../../db/helpers/kvStore.js";

export const CHATGPT_ATTEMPT_TTL_MS = 10 * 60 * 1000;
export const CHATGPT_ATTEMPT_TERMINAL_GRACE_MS = 60 * 1000;
export const CHATGPT_ATTEMPT_GRACE_MS = CHATGPT_ATTEMPT_TERMINAL_GRACE_MS;
export const CHATGPT_ATTEMPT_TERMINAL_TTL_MS = CHATGPT_ATTEMPT_TERMINAL_GRACE_MS;

const attempts = new Map();
const HOST_KV_SCOPE = "chatgpt-auth";
const HOST_KV_KEY = "agent-host-id";
let hostIdInflight = null;

function closeLoopback(attempt) {
  const loopback = attempt?.loopback;
  if (attempt) attempt.loopback = null;
  if (loopback && typeof loopback.close === "function") {
    try { loopback.close(); } catch {}
  }
}

function clearTimer(attempt) {
  if (attempt?._timer) {
    clearTimeout(attempt._timer);
    attempt._timer = null;
  }
}

function expireAttempt(state) {
  const attempt = attempts.get(state);
  if (!attempt) return;
  clearTimer(attempt);
  closeLoopback(attempt);
  attempts.delete(state);
}

function scheduleExpiry(attempt, delayMs) {
  clearTimer(attempt);
  attempt._timer = setTimeout(() => expireAttempt(attempt.state), Math.max(0, delayMs));
  if (typeof attempt._timer.unref === "function") attempt._timer.unref();
}

function isExpired(attempt) {
  const now = Date.now();
  if (attempt._expiresAt && now > attempt._expiresAt) return true;
  if ((attempt.phase === "done" || attempt.phase === "error") && attempt._expiresAt) return false;
  return now - attempt.createdAt > CHATGPT_ATTEMPT_TTL_MS;
}

function terminalizeAttempt(attempt, phase, result) {
  clearTimer(attempt);
  closeLoopback(attempt);
  delete attempt.codeVerifier;
  delete attempt.nonce;
  delete attempt.redirectUri;
  delete attempt.hostId;
  delete attempt.clientId;
  delete attempt.email;
  delete attempt.connectionId;
  attempt.phase = phase;
  attempt.result = result;
  attempt._terminalAt = Date.now();
  attempt._expiresAt = attempt._terminalAt + CHATGPT_ATTEMPT_TERMINAL_GRACE_MS;
  scheduleExpiry(attempt, CHATGPT_ATTEMPT_TERMINAL_GRACE_MS);
  return attempt;
}

export function registerChatGPTAttempt(attempt) {
  if (!attempt?.state) throw new Error("Missing ChatGPT sign-in attempt state");
  attempt.phase = attempt.phase || "pending";
  attempt.createdAt = attempt.createdAt || Date.now();
  attempt.result = attempt.result || {};
  attempt._expiresAt = attempt.createdAt + CHATGPT_ATTEMPT_TTL_MS;
  scheduleExpiry(attempt, attempt._expiresAt - Date.now());
  attempts.set(attempt.state, attempt);
  return attempt;
}

export function getChatGPTAttempt(state) {
  if (!state) return null;
  const attempt = attempts.get(state) || null;
  if (attempt && isExpired(attempt)) {
    expireAttempt(state);
    return null;
  }
  return attempt;
}
export const getAttempt = getChatGPTAttempt;
export const registerAttempt = registerChatGPTAttempt;

export function claimChatGPTAttempt(state) {
  const attempt = getChatGPTAttempt(state);
  if (!attempt || attempt.phase !== "pending") return null;
  attempt.phase = "exchanging";
  return attempt;
}
export const claimAttempt = claimChatGPTAttempt;

export function completeChatGPTAttempt(state, connectionId) {
  const attempt = attempts.get(state);
  if (!attempt) return null;
  return terminalizeAttempt(attempt, "done", { connectionId });
}
export const completeAttempt = completeChatGPTAttempt;

export function failChatGPTAttempt(state, error) {
  const attempt = attempts.get(state);
  if (!attempt) return null;
  return terminalizeAttempt(attempt, "error", { error: error instanceof Error ? error.message : String(error || "ChatGPT sign-in failed") });
}
export const failAttempt = failChatGPTAttempt;

export function cancelChatGPTAttempt(state) {
  const attempt = attempts.get(state);
  if (!attempt) return null;
  closeLoopback(attempt);
  if (attempt.phase === "pending") {
    return terminalizeAttempt(attempt, "error", { error: "Sign-in cancelled" });
  }
  if (attempt.phase === "exchanging") attempt._cancelled = true;
  return attempt;
}

export function isChatGPTAttemptActive(state) {
  const attempt = getChatGPTAttempt(state);
  return !!attempt && (attempt.phase === "pending" || attempt.phase === "exchanging") && !attempt._cancelled;
}
export const cancelAttempt = cancelChatGPTAttempt;

export function clearChatGPTAttempt(state) {
  const attempt = attempts.get(state);
  if (!attempt) return false;
  clearTimer(attempt);
  closeLoopback(attempt);
  attempts.delete(state);
  return true;
}

export async function getOrCreateChatGPTHostId() {
  if (hostIdInflight) return hostIdInflight;
  hostIdInflight = (async () => {
    const kv = makeKv(HOST_KV_SCOPE);
    const existing = await kv.get(HOST_KV_KEY, null);
    if (typeof existing === "string" && existing) return existing;
    const created = "urn:uuid:" + crypto.randomUUID();
    await kv.set(HOST_KV_KEY, created);
    const stored = await kv.get(HOST_KV_KEY, null);
    return typeof stored === "string" && stored ? stored : created;
  })();
  try {
    return await hostIdInflight;
  } finally {
    hostIdInflight = null;
  }
}
