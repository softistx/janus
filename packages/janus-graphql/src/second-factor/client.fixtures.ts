/** The client of the specs: `ask`, the operations, and the users they start from. */

import { totpAt } from '../../test/totp';
import type { Instance } from './instance.fixtures';
import { email, password } from './instance.fixtures';

export const ENROLL = `mutation { enrollSecondFactor { secret uri } }`;
export const ACTIVATE = `mutation($c: String!) { activateSecondFactor(code: $c) { recoveryCodes } }`;
export const REGENERATE = `mutation($c: String!) { regenerateRecoveryCodes(code: $c) { recoveryCodes } }`;
export const DISABLE = `mutation($c: String!) { disableSecondFactor(code: $c) }`;
export const STATUS = `{ secondFactor { enabled recoveryCodesLeft } }`;
export const SIGN_IN = `mutation($e: String!, $p: String!) { signIn(email: $e, password: $p) { __typename ... on JanusSecondFactorChallenge { challenge expiresAt methods passkeyOptions } ... on SecondFactorSignedIn { userId token } } }`;
export const CONFIRM = `mutation($c: String!, $k: String!) { confirmSecondFactor(challenge: $c, code: $k) { token userId expiresAt newDevice recoveryCodesLeft user { email } } }`;
export const RECOVER = `mutation($c: String!, $k: String!) { recoverSecondFactor(challenge: $c, recoveryCode: $k) { token userId recoveryCodesLeft } }`;
export const REQUEST_STEP_UP = `mutation { requestStepUp { via challenge expiresAt } }`;
export const CONFIRM_STEP_UP = `mutation($c: String!, $k: String!) { confirmStepUp(challenge: $c, code: $k) { confirmedAt confirmedUntil } }`;

export interface Answer {
	status: number;
	cookies: string[];
	headers: Headers;
	body: {
		// biome-ignore lint/suspicious/noExplicitAny: a spec reads whatever the query asked.
		data?: Record<string, any> | null;
		errors?: { message: string; extensions?: Record<string, unknown> }[];
	};
}

export type Ask = (
	query: string,
	headers?: Record<string, string>,
	variables?: Record<string, unknown>,
) => Promise<Answer>;

export function askOf(yoga: {
	fetch(url: string, init: RequestInit): Promise<Response> | Response;
}): Ask {
	return async (query, headers = {}, variables) => {
		const response = await yoga.fetch('http://yoga.test/graphql', {
			method: 'POST',
			headers: { 'content-type': 'application/json', ...headers },
			body: JSON.stringify({ query, variables }),
		});
		return {
			status: response.status,
			cookies: response.headers.getSetCookie(),
			headers: response.headers,
			body: await response.json(),
		};
	};
}

export const codeOf = (h: Instance, secret: string) =>
	totpAt(secret, h.clock.now().getTime());

/** Ada, signed up and signed in: her cookie, with no second factor yet. */
export async function ada(h: Instance) {
	await h.auth.signUp({ email, name: 'Ada', password });
	const first = await h.auth.signIn({ email, password });
	if (first.status !== 'signedIn') throw new Error('expected a session');
	return {
		user: first.user,
		token: first.token,
		cookie: `${h.auth.cookie.name}=${first.token}`,
	};
}

/** Ada with an active factor: its secret and ten recovery codes. */
export async function adaWithTotp(h: Instance) {
	const signed = await ada(h);
	const { secret } = await h.auth.secondFactor.enroll(signed.user);
	const { recoveryCodes } = await h.auth.secondFactor.activate(
		signed.user,
		codeOf(h, secret),
	);
	return { ...signed, secret, recoveryCodes };
}

/** An API key of Ada's, as a bearer header. */
export async function keyOf(
	h: Instance,
	signed: { user: { id: string }; token: string },
) {
	const proof = await h.auth.verifyEmail.send(signed.user);
	await h.auth.verifyEmail.confirm(proof.token);
	const current = await h.auth.authenticate({
		authorization: `Bearer ${signed.token}`,
	});
	if (current === null) throw new Error('expected a session');
	const key = await h.auth.apiKeys.create(current, {
		name: 'CI',
		lifetime: '30d',
	});
	return { authorization: `Bearer ${key.token}` };
}

export const cookieOf = (cookies: string[]) =>
	(cookies[0] ?? '').split(';')[0] ?? '';
