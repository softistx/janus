/** The authorization code record `approve` stores. */

import { hashOAuthSecret } from '../secrets';
import type {
	OAuthAuthorizationRequestRecord,
	OAuthCodeRecord,
} from '../store/types';
import type { OAuthAuthorizationDetail } from './authorization-details/types';
import type { ServerContext } from './options';

/** The code record: the request's binding plus what the user proved and allowed. */
export function codeRecordOf(
	ctx: ServerContext,
	input: {
		readonly code: string;
		readonly taken: OAuthAuthorizationRequestRecord;
		readonly userId: string;
		readonly grantId: string;
		readonly scopes: readonly string[];
		/** The details the consent allowed; `[]` for none (the record then has no field). */
		readonly authorizationDetails: readonly OAuthAuthorizationDetail[];
		readonly authTime: Date | undefined;
		readonly amr: readonly string[] | undefined;
		readonly acr: string | undefined;
		readonly sid: string | undefined;
		readonly now: Date;
	},
): OAuthCodeRecord {
	const { taken, authTime, amr, acr, sid, now, authorizationDetails } = input;
	return {
		codeHash: hashOAuthSecret(input.code),
		clientId: taken.clientId,
		userId: input.userId,
		grantId: input.grantId,
		redirectUri: taken.redirectUri,
		resource: taken.resource,
		scopes: [...input.scopes],
		...(authorizationDetails.length === 0
			? {}
			: { authorizationDetails: structuredClone([...authorizationDetails]) }),
		...(taken.nonce === undefined ? {} : { nonce: taken.nonce }),
		...(authTime === undefined
			? {}
			: { authTime: new Date(authTime.getTime()) }),
		...(amr === undefined ? {} : { amr: [...amr] }),
		...(acr === undefined ? {} : { acr }),
		...(sid === undefined ? {} : { sid }),
		codeChallenge: taken.codeChallenge,
		codeChallengeMethod: 'S256',
		...(taken.dpopJkt === undefined ? {} : { dpopJkt: taken.dpopJkt }),
		createdAt: now,
		expiresAt: new Date(now.getTime() + ctx.codeMs),
		consumedAt: null,
	};
}
