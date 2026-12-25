/** The `undoApproval` specs' shared setup: one user, consents over the code and device flows. Specs only. */

import { z } from 'zod';
import { deviceParams, deviceSetup, pollParams } from '../../test/device';
import {
	ada,
	codeOf,
	query,
	resource,
	setup,
	tokenRequest,
} from '../../test/flow';
import type { OAuthStore } from '../store/types';
import type { ApproveOptions } from './approve-types';
import type { OAuthEvent } from './events';

export const payment = (amount: number) => ({ type: 'payment', amount });

/** The resource with one detail type, for the specs that consent to details. */
export const paying = {
	[resource]: {
		scopes: ['read', 'write'],
		authorizationDetails: {
			payment: { schema: z.looseObject({ type: z.literal('payment') }) },
		},
	},
};

export async function undoSetup(overrides: Parameters<typeof setup>[0] = {}) {
	const seen: OAuthEvent[] = [];
	const env = setup({ events: (e) => void seen.push(e), ...overrides });
	await env.ready;
	const client = await env.store.findClient('client-1');
	if (client !== null) {
		// Lets the specs that serve `paying` consent to its detail type.
		await env.store.upsertClient({
			...client,
			authorizationDetailsTypes: ['payment'],
		});
	}
	const user = await env.auth.create(ada);
	return { ...env, user, seen };
}

export type UndoEnv = Awaited<ReturnType<typeof undoSetup>>;

/** One consent over the code flow; `extra` adds parameters to the authorization request. */
export async function consent(
	env: Pick<UndoEnv, 'oauth' | 'user'>,
	scope = 'read write',
	options: ApproveOptions = {},
	extra: Readonly<Record<string, string>> = {},
) {
	const { requestId } = await env.oauth.authorize(query({ scope, ...extra }));
	const answer = await env.oauth.approve(env.user, requestId, options);
	return { ...answer, code: codeOf(answer.redirectTo) };
}

export const exchange = (env: Pick<UndoEnv, 'oauth'>, code: string) =>
	env.oauth.exchangeCode(tokenRequest(code));

export async function active(
	env: Pick<UndoEnv, 'oauth'>,
	token: string,
): Promise<boolean> {
	return (await env.oauth.introspect({ token })).active;
}

export async function deviceUndoSetup() {
	const seen: OAuthEvent[] = [];
	const env = await deviceSetup({ events: (e) => void seen.push(e) });
	return { ...env, seen };
}

/** One consent over the device flow. */
export async function deviceConsent(
	env: Awaited<ReturnType<typeof deviceUndoSetup>>,
	scope = 'read write',
) {
	const started = await env.oauth.authorizeDevice(deviceParams({ scope }));
	const answer = await env.oauth.approveDevice(env.user, started.user_code);
	const poll = () => {
		env.clock.advance(6_000);
		return env.oauth.exchangeDeviceCode(pollParams(started.device_code));
	};
	return { ...answer, deviceCode: started.device_code, poll };
}

/**
 * Runs `hook` once, just before the next write to a grant, whichever store
 * method makes it.
 */
export function beforeWrite(store: OAuthStore, hook: () => unknown): void {
	const { upsertGrant, restoreGrant, revokeGrant } = store;
	if (restoreGrant === undefined) {
		throw new Error('the store has no restoreGrant');
	}
	const unpatch = () =>
		Object.assign(store, { upsertGrant, restoreGrant, revokeGrant });
	const first = async () => {
		unpatch();
		await hook();
	};
	const patched: Partial<OAuthStore> = {
		upsertGrant: async (record) => {
			await first();
			return upsertGrant(record);
		},
		restoreGrant: async (left, previous, at) => {
			await first();
			return restoreGrant(left, previous, at);
		},
		revokeGrant: async (id, at, options) => {
			await first();
			return revokeGrant(id, at, options);
		},
	};
	Object.assign(store, patched);
}
