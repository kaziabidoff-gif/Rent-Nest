/**
 * In-memory cache whose entries stay readable after they stop being fresh, so they can
 * be served when a refresh fails. Oldest-first eviction keeps memory bounded.
 */
export class StaleCache<T> {
  private readonly entries = new Map<string, { storedAt: number; value: T }>();

  constructor(
    private readonly freshMs: number,
    private readonly staleMs: number,
    private readonly maxEntries: number,
  ) {}

  get(key: string): { value: T; fresh: boolean; storedAt: number } | undefined {
    const entry = this.entries.get(key);
    if (!entry) return undefined;
    const age = Date.now() - entry.storedAt;
    if (age > this.freshMs + this.staleMs) {
      this.entries.delete(key);
      return undefined;
    }
    return { value: entry.value, fresh: age <= this.freshMs, storedAt: entry.storedAt };
  }

  set(key: string, value: T): void {
    this.entries.delete(key);
    while (this.entries.size >= this.maxEntries) {
      const oldest = this.entries.keys().next().value;
      if (oldest === undefined) break;
      this.entries.delete(oldest);
    }
    this.entries.set(key, { storedAt: Date.now(), value });
  }

  get size() {
    return this.entries.size;
  }
}
