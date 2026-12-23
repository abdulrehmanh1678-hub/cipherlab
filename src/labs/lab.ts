export type Verdict = 'broken' | 'conditional' | 'sound';

export interface Lab {
  id: string;
  title: string;
  group: 'Classical ciphers' | 'Modern secret-key' | 'Public-key' | 'Integrity' | 'Practice';
  /** One or two sentences under the title. */
  summary: string;
  /** How it holds up today. */
  verdict?: { kind: Verdict; text: string };
  /** Builds the lab inside `root`. Returns a clean-up function when something keeps running. */
  mount(root: HTMLElement, query: URLSearchParams): (() => void) | undefined;
}
