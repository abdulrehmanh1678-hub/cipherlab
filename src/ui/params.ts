/** Lab settings live in the address, like #/caesar?k=3, so any state can be bookmarked or shared. */

export interface Route {
  lab: string;
  query: URLSearchParams;
}

export function parseRoute(hash: string): Route {
  const [path = '', query = ''] = hash.replace(/^#\/?/, '').split('?', 2);
  return { lab: path, query: new URLSearchParams(query) };
}

/** Settings of one lab. Values that match the default stay out of the address. */
export class Params<T extends Record<string, string>> {
  private values: T;
  private readonly lab: string;
  private readonly defaults: T;

  constructor(lab: string, defaults: T, query: URLSearchParams) {
    this.lab = lab;
    this.defaults = defaults;
    this.values = { ...defaults };
    for (const key of Object.keys(defaults) as (keyof T & string)[]) {
      const value = query.get(key);
      if (value !== null) this.values[key] = value.slice(0, 4000) as T[typeof key];
    }
  }

  get<K extends keyof T>(key: K): T[K] {
    return this.values[key];
  }

  /** A whole number kept inside its range, or the default when the address holds nonsense. */
  int(key: keyof T & string, min: number, max: number): number {
    const value = Number(this.values[key]);
    const fallback = Number(this.defaults[key]);
    return Math.min(max, Math.max(min, Number.isInteger(value) ? value : fallback));
  }

  set(changes: Partial<T>): void {
    this.values = { ...this.values, ...changes };
    history.replaceState(null, '', this.hash());
  }

  hash(): string {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(this.values)) if (value !== this.defaults[key]) query.set(key, value);
    const text = query.toString();
    return `#/${this.lab}${text ? `?${text}` : ''}`;
  }
}
