/**
 * Browser- & Node-safe classifier for DashScope / Qwen TTS errors that must NOT be retried
 * (quota exhaustion, free-tier cap, arrearage, invalid API key, auth/forbidden, throttling).
 */
const NON_RETRYABLE_TTS_PATTERN =
  /AllocationQuota|FreeTierOnly|Arrearage|InvalidApiKey|Unauthorized|Forbidden|AccessDenied|Throttling|QuotaExceeded|InsufficientBalance|\b401\b|\b403\b|\b429\b|额度|余量不足|欠费|免费额度|账户余额/i;

export function isNonRetryableTtsError(errorText?: string | null): boolean {
  if (!errorText) return false;
  return NON_RETRYABLE_TTS_PATTERN.test(errorText);
}

export function isQuotaExhaustedTtsError(errorText?: string | null): boolean {
  if (!errorText) return false;
  return /AllocationQuota|FreeTierOnly|Arrearage|QuotaExceeded|InsufficientBalance|额度|余量不足|欠费|免费额度|账户余额/i.test(
    errorText,
  );
}
