export function string(value: unknown, max = 8192) {
  if (typeof value !== 'string' || value.length > max || value.includes('\0'))
    throw new Error('Invalid text.');
  return value;
}
export function integer(value: unknown, min: number, max: number) {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min || value > max)
    throw new Error('Invalid number.');
  return value;
}
export function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Invalid command data.');
  return value as Record<string, unknown>;
}
