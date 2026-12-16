export function isAllowedNavigationUrl(
  targetUrl: string,
  allowedTarget: string,
  isDevMode: boolean,
): boolean {
  try {
    const target = new URL(targetUrl);
    const allowed = new URL(allowedTarget);
    if (isDevMode) {
      return target.protocol === allowed.protocol && target.origin === allowed.origin;
    }
    return target.protocol === 'file:' && target.pathname === allowed.pathname;
  } catch {
    return false;
  }
}
