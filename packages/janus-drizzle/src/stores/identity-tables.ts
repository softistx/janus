import type { JanusTables } from '../tables';

/** The four tables the identity stores query; `socialLinks` is read apart, when defined. */
export type IdentityTable = 'users' | 'logins' | 'sessions' | 'tokens';
export type IdentityTables = Pick<JanusTables, IdentityTable>;
