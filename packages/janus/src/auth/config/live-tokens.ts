/**
 * Which of the codes, or links, sent to a user stay usable: `'latest'`, the
 * last one only — a request spends those sent before — or `'all'`, every one
 * until it lapses, is confirmed, or another of the same kind signs the user in.
 */
export type LiveTokens = 'latest' | 'all';
