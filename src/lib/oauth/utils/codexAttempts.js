
export const CODEX_ATTEMPT_TTL_MS = 10 * 60 * 1000;
export const CODEX_ATTEMPT_TERMINAL_GRACE_MS = 60 * 1000;
export const CODEX_ATTEMPT_GRACE_MS = CODEX_ATTEMPT_TERMINAL_GRACE_MS;
export const CODEX_ATTEMPT_TERMINAL_TTL_MS = CODEX_ATTEMPT_TERMINAL_GRACE_MS;

const attempts = new Map();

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
  return now - attempt.createdAt > CODEX_ATTEMPT_TTL_MS;
}

function terminalizeAttempt(attempt, phase, result) {
  clearTimer(attempt);
  closeLoopback(attempt);
  delete attempt.codeVerifier;
  delete attempt.nonce;
  delete attempt.redirectUri;
  delete attempt.hostId;
  delete attempt.clientID;
  delete attempt.email;
  delete attempt.connectionId;
  attempt.phase = phase;
  attempt.result = result;
  attempt._terminalAt = Date.now();
  attempt._expiresAt = attempt._terminalAt + CODEX_ATTEMPT_TERMINAL_GRACE_MS;
  scheduleExpiry(attempt, CODEX_ATTEMPT_TERMINAL_GRACE_MS);
  return attempt;
}

export function registerCodexAttempt(attempt) {
  if (!attempt?.state) throw new Error("Missing Codex sign-in attempt state");
  attempt.phase = attempt.phase || "pending";
  attempt.createdAt = attempt.createdAt || Date.now();
  attempt.result = attempt.result || {};
  attempt._expiresAt = attempt.createdAt + CODEX_ATTEMPT_TTL_MS;
  scheduleExpiry(attempt, attempt._expiresAt - Date.now());
  attempts.set(attempt.state, attempt);
  return attempt;
}

export function getCodexAttempt(state) {
  if (!state) return null;
  const attempt = attempts.get(state) || null;
  if (attempt && isExpired(attempt)) {
    expireAttempt(state);
    return null;
  }
  return attempt;
}

export function claimCodexAttempt(state) {
  const attempt = getCodexAttempt(state);
  if (!attempt || attempt.phase !== "pending") return null;
  attempt.phase = "exchanging";
  return attempt;
}

export function completeCodexAttempt(state, connectionId) {
  const attempt = attempts.get(state);
  if (!attempt) return null;
  return terminalizeAttempt(attempt, "done", { connectionId });
}

export function failCodexAttempt(state, error) {
  const attempt = attempts.get(state);
  if (!attempt) return null;
  return terminalizeAttempt(attempt, "error", { error: error instanceof Error ? error.message : String(error || "Codex sign-in failed") });
}

export function cancelCodexAttempt(state) {
  const attempt = attempts.get(state);
  if (!attempt) return null;
  closeLoopback(attempt);
  if (attempt.phase === "pending") {
    return terminalizeAttempt(attempt, "error", { error: "Sign-in cancelled" });
  }
  if (attempt.phase === "exchanging") attempt._cancelled = true;
  return attempt;
}

export function isCodexAttemptActive(state) {
  const attempt = getCodexAttempt(state);
  return !!attempt && (attempt.phase === "pending" || attempt.phase === "exchanging") && !attempt._cancelled;
}

export function clearCodexAttempt(state) {
  const attempt = attempts.get(state);
  if (!attempt) return false;
  clearTimer(attempt);
  closeLoopback(attempt);
  attempts.delete(state);
  return true;
}
