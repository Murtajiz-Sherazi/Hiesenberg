export function demoPasswordWarning(key: string): string {
  return key.length < 12 || new Set(key).size < 4 ||
    /(password|qwerty|123456|letmein|changeme|heisenberg|demo.?key)/i.test(key) ||
    /(.{1,8})\1\1/.test(key)
    ? "This password is easy to guess. You can still use it for the shared demo if you accept the risk."
    : "";
}
