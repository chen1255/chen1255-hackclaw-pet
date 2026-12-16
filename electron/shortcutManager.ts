export const FIXED_GLOBAL_SHORTCUTS = [
  'Alt+Shift+P',
  'Alt+Shift+H',
  'Alt+Shift+V',
  'Alt+Shift+M',
  'Alt+Shift+X',
  'Alt+Shift+S',
  'Alt+Shift+W',
  'Alt+Shift+L',
] as const;

const MODIFIER_ALIASES: Record<string, string> = {
  ctrl: 'control',
  control: 'control',
  alt: 'alt',
  option: 'alt',
  altgr: 'altgr',
  shift: 'shift',
  cmd: 'command',
  command: 'command',
  cmdorctrl: 'commandorcontrol',
  commandorcontrol: 'commandorcontrol',
  super: 'super',
  meta: 'super',
};

export function canonicalizeAccelerator(acc: string): string {
  const parts = (acc || '')
    .split('+')
    .map((p) => p.trim().toLowerCase())
    .filter(Boolean);
  if (parts.length === 0) return '';

  const modifiers = new Set<string>();
  const keys: string[] = [];
  for (const part of parts) {
    const mod = MODIFIER_ALIASES[part];
    if (mod) {
      modifiers.add(mod);
    } else {
      keys.push(part);
    }
  }
  return [...[...modifiers].sort(), ...keys].join('+');
}

export function isReservedShortcut(
  accelerator: string,
  reserved: readonly string[] = FIXED_GLOBAL_SHORTCUTS,
): boolean {
  const canon = canonicalizeAccelerator(accelerator);
  if (!canon) return false;
  return reserved.some((item) => canonicalizeAccelerator(item) === canon);
}

export interface GlobalShortcutApi {
  isRegistered(accelerator: string): boolean;
  register(accelerator: string, callback: () => void): boolean;
  unregister(accelerator: string): void;
}

export class QuickMuteShortcutController {
  private currentAccelerator: string;
  private registered = false;

  constructor(
    private readonly api: GlobalShortcutApi,
    initialAccelerator = 'Alt+M',
  ) {
    this.currentAccelerator = (initialAccelerator || '').trim() || 'Alt+M';
  }

  getCurrent(): string {
    return this.currentAccelerator;
  }

  apply(accelerator: string, onTrigger: () => void): string {
    const next = (accelerator || '').trim() || 'Alt+M';
    const nextCanon = canonicalizeAccelerator(next);
    const prev = this.currentAccelerator;
    const prevCanon = canonicalizeAccelerator(prev);

    if (isReservedShortcut(next)) {
      console.warn(`[Hackclaw] 一键闭麦快捷键与系统内置热键冲突，已拒绝覆盖：${next}`);
      return this.currentAccelerator;
    }

    if (this.registered && nextCanon === prevCanon) {
      return this.currentAccelerator;
    }

    if (this.api.isRegistered(next)) {
      console.warn(`[Hackclaw] 一键闭麦快捷键已被占用，保留原快捷键 ${prev}：${next}`);
      return this.currentAccelerator;
    }

    try {
      const ok = this.api.register(next, onTrigger);
      if (!ok) {
        console.warn(`[Hackclaw] 一键闭麦快捷键注册失败：${next}`);
        return this.currentAccelerator;
      }
      if (this.registered && prevCanon !== nextCanon) {
        try {
          this.api.unregister(prev);
        } catch {
          // ignore cleanup failures
        }
      }
      this.currentAccelerator = next;
      this.registered = true;
    } catch (err) {
      console.warn('[Hackclaw] 一键闭麦快捷键注册异常：', err);
    }
    return this.currentAccelerator;
  }

  resetOnUnregisterAll(): void {
    this.registered = false;
  }
}
