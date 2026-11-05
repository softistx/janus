/**
 * Social sign-in's shared setup for the specs of `src/social/*.spec.ts`: a
 * provider that does no HTTP, an instance wired with it, the routes mounted
 * under `/auth/social`, and the cookie jar a browser would keep.
 */

import {
	createMemoryStores,
	fixedClock,
	janus,
	type SocialIdentity,
	type SocialProvider,
	scryptHasher,
} from '@softistx/janus';
import { Hono } from 'hono';
import { z } from 'zod';
import { janusErrors } from '../src/errors';
import { socialRoutes } from '../src/social/routes';
import { totpAt } from './totp';

export const adaIdentity: SocialIdentity = {
	accountId: 'google-ada',
	email: 'ada@example.test',
	emailVerified: true,
	name: 'Ada Lovelace',
};

/** A provider that checks `state` as a real one does and answers the identity registered for `code`. */
export function fakeProvider() {
	const answers = new Map<string, SocialIdentity | Error>();
	const provider: SocialProvider = {
		async authorizationUrl({ state }) {
			return new URL(`https://idp.test/authorize?state=${state}`);
		},
		async exchange({ callback, state }) {
			if (callback.get('state') !== state) throw new Error('state mismatch');
			const answer = answers.get(callback.get('code') ?? '');
			if (answer === undefined) throw new Error('invalid_grant');
			if (answer instanceof Error) throw answer;
			return answer;
		},
	};
	return {
		provider,
		answer: (code: string, identity: SocialIdentity | Error) =>
			void answers.set(code, identity),
	};
}

export const HOUR = 3_600_000;

function secondFactorConfig(on: boolean) {
	return on
		? {
				secondFactor: {
					issuer: 'Clinic',
					keys: [{ id: 'k1', key: Buffer.alloc(32, 1).toString('base64') }],
				},
			}
		: {};
}

export function setup(
	options: { secure?: boolean; secondFactor?: boolean } = {},
) {
	const clock = fixedClock(Date.UTC(2026, 10, 4));
	const idp = fakeProvider();
	const outage = { on: false, redeem: false };
	const stores = createMemoryStores();
	const insert = stores.tokens.insertToken.bind(stores.tokens);
	const consume = stores.tokens.consumeToken.bind(stores.tokens);
	const auth = janus({
		user: z.strictObject({ email: z.email(), name: z.string() }),
		password: { login: 'email' },
		store: {
			...stores,
			tokens: {
				...stores.tokens,
				insertToken: (record) => {
					if (outage.on) throw new Error('connection refused');
					return insert(record);
				},
				consumeToken: (...args) => {
					if (outage.redeem) throw new Error('connection refused');
					return consume(...args);
				},
			},
		},
		hasher: scryptHasher({ cost: 10 }),
		clock,
		...(options.secure === undefined
			? {}
			: { cookie: { secure: options.secure } }),
		// Typed as no keys at all, so a setup without a second factor keeps the
		// plain sign-in result its specs read `token` from.
		...(secondFactorConfig(options.secondFactor === true) as Record<
			never,
			never
		>),
		social: {
			providers: { idp: idp.provider },
			signUp: (profile) => ({
				email: profile.email ?? '',
				name: profile.name ?? 'Unnamed',
			}),
		},
	});
	const seen: { refusal?: string; challenge?: string } = {};
	const routes = new Hono()
		.route(
			'/auth/social',
			socialRoutes(auth, {
				clock,
				onSecondFactor: (c, result) => {
					seen.challenge = (
						result as unknown as { challenge: string }
					).challenge;
					return c.text('second factor', 202);
				},
			}),
		)
		.get('/whoami', async (c) => {
			const current = await auth.authenticate(c.req.raw);
			return c.json({ user: current?.user.email ?? null });
		});
	routes.onError(janusErrors());
	return { auth, idp, clock, outage, routes, seen };
}

/** The `name=value` pairs of a response's `Set-Cookie` headers, a browser's jar in miniature. */
export function jar(response: Response): Record<string, string> {
	const cookies: Record<string, string> = {};
	for (const header of response.headers.getSetCookie()) {
		const [pair = ''] = header.split(';');
		const at = pair.indexOf('=');
		cookies[pair.slice(0, at)] = pair.slice(at + 1);
	}
	return cookies;
}

export function cookieHeader(cookies: Record<string, string>): string {
	return Object.entries(cookies)
		.filter(([, value]) => value !== '')
		.map(([name, value]) => `${name}=${value}`)
		.join('; ');
}

/** The callback URL path for the `state` the redirect to the provider carried. */
export function callbackFor(location: string, code: string): string {
	const state = new URL(location).searchParams.get('state') ?? '';
	return `/auth/social/idp/callback?code=${code}&state=${state}`;
}

/**
 * Gives `user` an active second factor. `setup({ secondFactor: true })` wires
 * it, but its type is the plain one, so the call goes through a cast.
 */
export async function activateSecondFactor(
	auth: ReturnType<typeof setup>['auth'],
	user: { readonly id: string },
	now: number,
): Promise<void> {
	const factor = (
		auth as unknown as {
			secondFactor: {
				enroll(user: unknown): Promise<{ secret: string }>;
				activate(user: unknown, code: string): Promise<unknown>;
			};
		}
	).secondFactor;
	const { secret } = await factor.enroll(user);
	await factor.activate(user, totpAt(secret, now));
}
