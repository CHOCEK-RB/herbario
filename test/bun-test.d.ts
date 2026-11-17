declare module "bun:test" {
  export function describe(name: string, fn: () => void): void;
  export function test(name: string, fn: () => void): void;
  export const mock: {
    module(id: string, factory: () => unknown): void;
  };
  export function expect<T>(actual: T): {
    toBe(expected: T): void;
    toEqual(expected: unknown): void;
    toContain(expected: string): void;
    toHaveLength(expected: number): void;
    toThrow(): void;
  };
}
