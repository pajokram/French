export const levels = [
  { id: 'A', label: 'A1–A2' },
  { id: 'B', label: 'B1–B2' },
  { id: 'C', label: 'C1–C2' },
] as const;

export type Level = (typeof levels)[number]['id'];

export function parseLevel(value: unknown): Level | undefined {
  return levels.find((level) => level.id === value)?.id;
}
