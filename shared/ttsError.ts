/**
 * Browser- & Node-safe classifier for DashScope / Qwen TTS errors that must NOT be retried
 * (quota exhaustion, free-tier cap, arrearage, invalid API key, auth/forbidden, throttling).
 */
const NON_RETRYABLE_TTS_PATTERN =
  /AllocationQuota|FreeTierOnly|Arrearage|InvalidApiKey|Unauthorized|Forbidden|AccessDenied|Throttling|QuotaExceeded|InsufficientBalance|\b1004\b|\b1008\b|\b2054\b|invalid.?api.?key|login.?fail|insufficient.?balance|\b401\b|\b403\b|\b429\b|额度|余量不足|欠费|免费额度|账户余额/i;

export function isNonRetryableTtsError(errorText?: string | null): boolean {
  if (!errorText) return false;
  return NON_RETRYABLE_TTS_PATTERN.test(errorText);
}

export function isQuotaExhaustedTtsError(errorText?: string | null): boolean {
  if (!errorText) return false;
  return /AllocationQuota|FreeTierOnly|Arrearage|QuotaExceeded|InsufficientBalance|\b1008\b|insufficient.?balance|额度|余量不足|欠费|免费额度|账户余额/i.test(
    errorText,
  );
}

export function shouldUseQwenWsTts(model: string): boolean {
  const m = model.trim().toLowerCase();
  if (m.startsWith('qwen3-tts')) return false;
  return (
    m.startsWith('qwen-audio-') ||
    m.startsWith('cosyvoice') ||
    m.includes('tts-plus') ||
    m.includes('tts-realtime')
  );
}
