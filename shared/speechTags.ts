export const MINIMAX_TAG_COOLDOWN_TURNS = 3;

export const MINIMAX_INTERJECTION_TAG_NAMES = [
  'laughs',
  'chuckle',
  'coughs',
  'clear-throat',
  'groans',
  'breath',
  'pant',
  'inhale',
  'exhale',
  'gasps',
  'sniffs',
  'sighs',
  'snorts',
  'burps',
  'lip-smacking',
  'humming',
  'hissing',
  'emm',
  'sneezes',
] as const;

const TAG_ALT = MINIMAX_INTERJECTION_TAG_NAMES.join('|');
const MINIMAX_INTERJECTION_TAG_TEST_RE = new RegExp(`\\(\\s*(?:${TAG_ALT})\\s*\\)`, 'i');
const MINIMAX_INTERJECTION_TAG_GLOBAL_RE = new RegExp(`\\(\\s*(?:${TAG_ALT})\\s*\\)`, 'gi');
const MINIMAX_PAUSE_TAG_TEST_RE = /<#\d+(?:\.\d{1,2})?#>/;
const MINIMAX_PAUSE_TAG_GLOBAL_RE = /<#\d+(?:\.\d{1,2})?#>/g;
const MINIMAX_PAUSE_BETWEEN_WORDS_RE =
  /([\u4e00-\u9fa5A-Za-z0-9])\s*<#\d+(?:\.\d{1,2})?#>\s*(?=[\u4e00-\u9fa5A-Za-z0-9])/g;
const QWEN_STRAY_TAG_GLOBAL_RE =
  /\[(?:gasp|excited|giggles|mischievously|whispers|sighing|empathetic|snorts|tired|bored|amazed|laughing)[a-z\s]*\]/gi;

export function hasMinimaxInterjectionTag(text: string): boolean {
  return MINIMAX_INTERJECTION_TAG_TEST_RE.test(text);
}

export function hasMinimaxPauseTag(text: string): boolean {
  return MINIMAX_PAUSE_TAG_TEST_RE.test(text);
}

/**
 * Strips MiniMax Speech 2.8 inline performance tags (`(chuckle)`, `<#0.35#>`) and any
 * accidental Qwen bracket tags so frontend chat bubbles and logs stay clean human prose.
 */
export function stripSpeechPerformanceTagsForDisplay(text: string, isStreaming = false): string {
  if (!text) return '';

  let out = text
    .replace(MINIMAX_INTERJECTION_TAG_GLOBAL_RE, '')
    .replace(QWEN_STRAY_TAG_GLOBAL_RE, '')
    .replace(MINIMAX_PAUSE_BETWEEN_WORDS_RE, '$1…')
    .replace(MINIMAX_PAUSE_TAG_GLOBAL_RE, '');

  if (isStreaming) {
    out = out.replace(/<#[\d.]*#?$/, '');
    const parenMatch = out.match(/\(\s*([a-z-]{0,14})$/i);
    if (parenMatch) {
      const frag = (parenMatch[1] ?? '').toLowerCase();
      if (!frag || MINIMAX_INTERJECTION_TAG_NAMES.some((name) => name.startsWith(frag))) {
        out = out.slice(0, out.length - parenMatch[0].length);
      }
    }
    const qwenFragMatch = out.match(/\[(?:g|ga|gas|gasp|e|ex|exci|gi|gig|mi|wh|si|sn|ti|bo|am|la)[a-z\s]*$/i);
    if (qwenFragMatch) {
      out = out.slice(0, out.length - qwenFragMatch[0].length);
    }
  }

  return out
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]+([，。！？、；：…,.!?])/g, '$1')
    .trim();
}

/**
 * Strips MiniMax inline tags before sending text to Qwen TTS or browser `speechSynthesis`
 * so fallback voices never read `(gasps)` or `<#0.35#>` aloud.
 */
export function stripSpeechPerformanceTagsForQwen(text: string): string {
  if (!text) return '';
  return text
    .replace(MINIMAX_INTERJECTION_TAG_GLOBAL_RE, '')
    .replace(MINIMAX_PAUSE_BETWEEN_WORDS_RE, '$1，')
    .replace(MINIMAX_PAUSE_TAG_GLOBAL_RE, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]+([，。！？、；：…,.!?])/g, '$1')
    .trim();
}

export class ParalinguisticTagCooldown {
  private turnsSinceLastTag: number;

  constructor(private readonly cooldownTurns = MINIMAX_TAG_COOLDOWN_TURNS) {
    this.turnsSinceLastTag = cooldownTurns;
  }

  canInjectTag(): boolean {
    return this.turnsSinceLastTag >= this.cooldownTurns;
  }

  recordTurn(usedTag: boolean): void {
    if (usedTag) {
      // With cooldownTurns = 3, turn N gets 1 and turns N+1 / N+2 have < 3 so turn N+3 is eligible again
      this.turnsSinceLastTag = 1;
    } else {
      this.turnsSinceLastTag = Math.min(this.cooldownTurns, this.turnsSinceLastTag + 1);
    }
  }

  reset(): void {
    this.turnsSinceLastTag = this.cooldownTurns;
  }
}

export function detectParalinguisticTagCooldown(
  recentTexts?: string[],
  cooldownTurns = MINIMAX_TAG_COOLDOWN_TURNS,
): { inCooldown: boolean; recentHits: number } {
  const windowSize = Math.max(1, cooldownTurns - 1);
  const recent = (recentTexts ?? [])
    .map((t) => (t ?? '').trim())
    .filter(Boolean)
    .slice(-windowSize);
  const recentHits = recent.filter((t) => hasMinimaxInterjectionTag(t)).length;
  return {
    inCooldown: recentHits > 0,
    recentHits,
  };
}
