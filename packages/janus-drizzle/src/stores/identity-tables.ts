import type { JanusTables } from '../tables';

/** The five tables the identity stores query. */
export type IdentityTable =
	| 'users'
	| 'logins'
	| 'sessions'
	| 'tokens'
	| 'socialLinks';
export type IdentityTables = Pick<JanusTables, IdentityTable>;
