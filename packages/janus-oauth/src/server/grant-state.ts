/** Whether a grant holds exactly the state a consent left it in. */

import type { OAuthGrantRecord, OAuthGrantState } from '../store/types';
import { canonicalAuthorizationDetails } from './authorization-details/canonical';
import { sameBound } from './bound';

/** The same `updatedAt`, scopes in order, bound object and details (compared canonically, the list in order). */
export const holdsState = (
	grant: OAuthGrantRecord,
	state: OAuthGrantState,
): boolean =>
	grant.updatedAt.getTime() === state.updatedAt.getTime() &&
	grant.scopes.length === state.scopes.length &&
	grant.scopes.every((scope, i) => scope === state.scopes[i]) &&
	sameBound(grant.bound, state.bound) &&
	canonicalAuthorizationDetails(grant.authorizationDetails ?? []) ===
		canonicalAuthorizationDetails(state.authorizationDetails ?? []);
