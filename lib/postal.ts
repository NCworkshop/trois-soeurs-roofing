export function normalizePostalCode(value: string): string | null {
  const compact = value.toUpperCase().replace(/[^A-Z0-9]/g, "");

  if (!/^[ABCEGHJNPRSTVXY]\d[ABCEGHJNPRSTVWXYZ]\d[ABCEGHJNPRSTVWXYZ]\d$/.test(compact)) {
    return null;
  }

  return `${compact.slice(0, 3)} ${compact.slice(3)}`;
}

export function validEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function validPhone(value: string): boolean {
  const digits = value.replace(/\D/g, "");
  return digits.length >= 7 && digits.length <= 15;
}
