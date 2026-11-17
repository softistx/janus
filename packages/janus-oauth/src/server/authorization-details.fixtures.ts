/** The authorization details flow specs' shared setup. Specs only: no case lives here. */

import { z } from 'zod';
import {
	ada,
	clientId,
	codeOf,
	query,
	redirectUri,
	resource,
	setup,
} from '../../test/flow';
import type { OAuthAuthorizationDetail } from './authorization-details';

/** A client that never opted in to a type. */
export const plainId = 'plain-1';

export const payment = {
	type: 'payment',
	amount: 12.5,
	currency: 'EUR',
} as const;
export const refund = { type: 'payment', amount: 3, currency: 'EUR' } as const;
export const account = { type: 'account', identifier: 'acc-1' } as const;

const paymentSchema = z.strictObject({
	type: z.literal('payment'),
	locations: z.array(z.string()).optional(),
	amount: z.number().positive(),
	currency: z.string().length(3),
});
const accountSchema = z.strictObject({
	type: z.literal('account'),
	identifier: z.string(),
});

/** The wire text of details. */
export const wire = (...details: readonly object[]): string =>
	JSON.stringify(details);

/** The `resources` option of a server that declares `payment` and `account` on `resource`. */
export const detailsResources = (scopes: string[] = ['read', 'write']) => ({
	[resource]: {
		scopes,
		authorizationDetails: {
			payment: { schema: paymentSchema },
			account: { schema: accountSchema },
		},
	},
});

/**
 * A server whose resource declares `payment` and `account` (and offers the
 * scopes `read` and `write`, or none with `scopeless`), ready: `clientId`
 * lists both types, `plainId` none. `overrides` change any server option.
 */
export async function detailsSetup(
	overrides: Parameters<typeof setup>[0] = {},
	scopes: string[] = ['read', 'write'],
) {
	const env = setup({
		resources: detailsResources(scopes),
		...overrides,
	});
	await env.ready;
	const now = env.clock.now();
	await env.store.upsertClient({
		id: clientId,
		name: 'Example client',
		redirectUris: [redirectUri],
		source: 'registered',
		createdAt: now,
		expiresAt: null,
		authorizationDetailsTypes: ['payment', 'account'],
	});
	await env.store.upsertClient({
		id: plainId,
		name: 'Plain client',
		redirectUris: [redirectUri],
		source: 'registered',
		createdAt: now,
		expiresAt: null,
	});
	return env;
}

type Env = Awaited<ReturnType<typeof detailsSetup>>;

/**
 * Signs `ada` in and runs `/authorize` with `details` (the wire parameter, and
 * `scope` unless it is `undefined`), then `approve` (all of them, or `allow`):
 * the code that opens the grant, and the ids to inspect it.
 */
export async function consented(
	env: Env,
	input: {
		readonly details: readonly object[];
		readonly scope?: string | undefined;
		readonly allow?: readonly OAuthAuthorizationDetail[];
	},
) {
	const user = await env.auth.create(ada);
	const { requestId } = await env.oauth.authorize(
		query({
			authorization_details:
				input.details.length === 0 ? undefined : wire(...input.details),
			scope: 'scope' in input ? input.scope : 'read',
		}),
	);
	const { redirectTo, grantId } = await env.oauth.approve(
		user,
		requestId,
		input.allow === undefined
			? undefined
			: { authorizationDetails: input.allow },
	);
	return { user, grantId, code: codeOf(redirectTo) };
}
