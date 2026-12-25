/**
 * Social sign-in's shared setup, for the specs of `src/auth/social/`: a fake
 * provider that does no HTTP, instances wired with it, and the callback a
 * visitor's browser would bring back. No case lives here.
 */

import { z } from 'zod';
import type {
	FederatedAmr,
	SocialConfig,
	SocialIdentity,
	SocialProvider,
	SocialStepUpRequest,
} from '../src/auth/config';
import type { UserEvent, UserEventListener } from '../src/auth/events';
import { janus } from '../src/auth/janus';
import { createMemoryStores } from '../src/auth/port/memory';
import type { JanusStores } from '../src/auth/port/types';
import type { SocialFlowStart } from '../src/auth/types';
import { fixedClock } from '../src/time/clock';
import { hasher, person } from './auth';
import { key } from './second-factor';

/** What one `authorizationUrl` call was handed. */
export interface Asked {
	readonly state: string;
	readonly nonce: string;
	readonly codeVerifier: string;
	/** The step-up the flow asked for. */
	readonly stepUp: SocialStepUpRequest | null;
}

/**
 * A provider that does no HTTP. `authorizationUrl` records what it is handed
 * and puts `state` in the URL; `exchange` answers the identity registered for
 * the callback's `code`, or throws what was registered, after checking `state`
 * as a real provider does. `supportsStepUp` makes it a provider that takes
 * a step-up request: both calls record the `stepUp` they were given.
 */
export function fakeProvider(
	name = 'idp',
	supportsStepUp = false,
	federatedAmr?: FederatedAmr,
	satisfiesSecondFactor?: boolean,
) {
	const asked: Asked[] = [];
	const exchanged: Asked[] = [];
	const answers = new Map<string, SocialIdentity | Error>();
	let unreachable = false;

	const provider: SocialProvider = {
		...(supportsStepUp ? { supportsStepUp } : {}),
		...(federatedAmr === undefined ? {} : { federatedAmr }),
		...(satisfiesSecondFactor === undefined ? {} : { satisfiesSecondFactor }),
		async authorizationUrl(flow) {
			if (unreachable) throw new Error('connect ECONNREFUSED');
			asked.push(flow);
			return new URL(`https://${name}.test/authorize?state=${flow.state}`);
		},
		async exchange(flow) {
			exchanged.push({
				state: flow.state,
				nonce: flow.nonce,
				codeVerifier: flow.codeVerifier,
				stepUp: flow.stepUp,
			});
			if (flow.callback.get('state') !== flow.state) {
				throw new Error('state mismatch');
			}
			const answer = answers.get(flow.callback.get('code') ?? '');
			if (answer === undefined) throw new Error('invalid_grant');
			if (answer instanceof Error) throw answer;
			return answer;
		},
	};
	return {
		provider,
		asked,
		exchanged,
		/** Registers the identity a callback with this `code` is traded for. */
		answer(code: string, identity: SocialIdentity | Error) {
			answers.set(code, identity);
		},
		unreachable(value = true) {
			unreachable = value;
		},
	};
}

/** The callback the provider redirects to, for a flow started with `start`. */
export function callbackOf(start: SocialFlowStart, code: string) {
	const state = new URL(start.url).searchParams.get('state') ?? '';
	return new URLSearchParams({ code, state });
}

export const ada = { email: 'ada@example.test', name: 'Ada Lovelace' };

/** A verified Google identity for `ada`. */
export const adaGoogle: SocialIdentity = {
	accountId: 'google-ada',
	email: ada.email,
	emailVerified: true,
	name: ada.name,
};

export const password = 'correct horse';

const fields = (profile: { email: string | null; name?: string }) => ({
	email: profile.email ?? '',
	name: profile.name ?? 'Unnamed',
});

/**
 * One user type with a password and two providers, sign-up allowed. Options
 * change the sign-up, hand it another store or a listener.
 */
export function social(
	options: {
		store?: JanusStores;
		events?: UserEventListener;
		signUp?: false | typeof fields;
		secondFactor?: boolean;
		/** Whether the google and github fakes set `supportsStepUp`. */
		stepUp?: boolean;
		/** The google fake's `federatedAmr`. */
		federatedAmr?: FederatedAmr;
		/** The google fake's `satisfiesSecondFactor`. */
		satisfiesSecondFactor?: boolean;
		/** `social.unverifiedHolder`; left out, the default (`'refuse'`). */
		unverifiedHolder?: SocialConfig['unverifiedHolder'];
		/** Wires `devices`, so a sign-in can report a new one. */
		devices?: boolean;
	} = {},
) {
	const google = fakeProvider(
		'google',
		options.stepUp === true,
		options.federatedAmr,
		options.satisfiesSecondFactor,
	);
	const github = fakeProvider('github', options.stepUp === true);
	const clock = fixedClock(Date.UTC(2026, 10, 4));
	const store = options.store ?? createMemoryStores();
	const received: UserEvent[] = [];
	const auth = janus({
		user: person,
		password: { login: 'email' },
		store,
		hasher,
		clock,
		social: {
			providers: { google: google.provider, github: github.provider },
			signUp: options.signUp === undefined ? fields : options.signUp,
			...(options.unverifiedHolder === undefined
				? {}
				: { unverifiedHolder: options.unverifiedHolder }),
		},
		events: options.events ?? ((event) => void received.push(event)),
		...(options.devices === true
			? { devices: { keys: [{ id: 'd1', key: key(7) }] } }
			: {}),
		...(options.secondFactor === true
			? {
					secondFactor: { issuer: 'Clinic', keys: [{ id: 'k1', key: key(1) }] },
				}
			: {}),
	});
	return { auth, google, github, clock, store, received };
}

/** A type with no password, as a passwordless application wires it. */
export function passwordless(options: { store?: JanusStores } = {}) {
	const google = fakeProvider('google');
	const clock = fixedClock(Date.UTC(2026, 10, 4));
	const received: UserEvent[] = [];
	const auth = janus({
		user: z.strictObject({ email: z.email(), name: z.string() }),
		store: options.store ?? createMemoryStores(),
		clock,
		social: { providers: { google: google.provider }, signUp: fields },
		events: (event) => void received.push(event),
	});
	return { auth, google, clock, received };
}

/** Starts a sign-in, has the provider answer `identity`, and completes it. */
export async function signInThrough(
	harness: ReturnType<typeof social>,
	identity: SocialIdentity,
	provider: 'google' | 'github' = 'google',
) {
	const flow = harness[provider];
	const start = await harness.auth.social.start({ provider });
	flow.answer('c1', identity);
	return harness.auth.social.complete({
		callback: callbackOf(start, 'c1'),
		flow: start.flow,
	});
}

/** `ada`, signed up with a password and verified the ordinary way: the password stays. */
export async function verifiedMember(auth: ReturnType<typeof social>['auth']) {
	const { user } = await auth.signUp({ ...ada, password });
	const sent = await auth.verifyEmail.send(user);
	if (sent === null) throw new Error('expected a verification token');
	await auth.verifyEmail.confirm(sent.token);
	return user;
}
