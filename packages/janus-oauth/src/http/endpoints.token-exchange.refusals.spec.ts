import { describe, expect, it } from 'bun:test';
import { basic } from '../../test/flow';
import {
	dpopClock,
	dpopOf,
	holder,
} from '../server/dpop/endpoint-proof.fixtures';
import {
	exchanger,
	exchangerId,
	policyOption,
	withExchanger,
} from '../server/token-exchange/grant.fixtures';
import { ACCESS_TOKEN_TYPE } from '../server/token-exchange/token-pair';
import { TOKEN_EXCHANGE_GRANT } from '../store/types';
import { form, wire } from './endpoints.fixtures';

const body = (subject: string) => ({
	grant_type: TOKEN_EXCHANGE_GRANT,
	subject_token: subject,
	subject_token_type: ACCESS_TOKEN_TYPE,
});
const authorization = basic(exchanger.clientId, exchanger.clientSecret);

async function wireExchange(overrides: Parameters<typeof wire>[0] = {}) {
	const env = wire({ tokenExchange: policyOption(), ...overrides });
	return { ...env, ...(await withExchanger(env)) };
}

/** The token endpoint's answer to an exchange of `subject`, and what `onError` was told. */
async function exchangeOf(
	env: Awaited<ReturnType<typeof wireExchange>>,
	subject: string,
) {
	const response = await env.endpoints.token(
		form(body(subject), { authorization }),
	);
	return { response, answer: (await response.json()) as { error: string } };
}

describe('token endpoint: token exchange refusals', () => {
	it('is invalid_dpop_proof without a proof when the exchanging client requires DPoP-bound tokens', async () => {
		const { replay } = dpopClock();
		const env = await wireExchange({ dpop: { replay } });
		const { token } = await env.issue();
		const client = await env.store.findClient(exchangerId);
		await env.store.upsertClient({
			...(client as NonNullable<typeof client>),
			dpopBoundAccessTokens: true,
		});
		const { response, answer } = await exchangeOf(env, token);
		expect(response.status).toBe(400);
		expect(answer.error).toBe('invalid_dpop_proof');
		expect(env.errors).toEqual([
			'invalid_dpop_proof: this client requires DPoP-bound access tokens: send a DPoP proof',
		]);
	});

	it('is invalid_dpop_proof without a proof when the server requires DPoP', async () => {
		const { clock, replay } = dpopClock();
		const env = await wireExchange({ clock, dpop: { replay, required: true } });
		const key = await holder(clock.now());
		const { token } = await env.issue(
			env.owner,
			['read', 'write'],
			dpopOf(await key.sign()),
		);
		const { response, answer } = await exchangeOf(env, token);
		expect(response.status).toBe(400);
		expect(answer.error).toBe('invalid_dpop_proof');
		expect(env.errors).toEqual([
			'invalid_dpop_proof: this server requires DPoP-bound access tokens: send a DPoP proof',
		]);
	});

	it('is invalid_grant for an exchanged token used as a subject, impersonation or not', async () => {
		const env = await wireExchange({
			tokenExchange: policyOption({ mode: 'impersonation' }),
		});
		const { token } = await env.issue();
		const first = await exchangeOf(env, token);
		expect(first.response.status).toBe(200);
		const exchanged = (first.answer as unknown as { access_token: string })
			.access_token;
		const { response, answer } = await exchangeOf(env, exchanged);
		expect(response.status).toBe(400);
		expect(answer.error).toBe('invalid_grant');
		expect(env.errors).toEqual([
			'invalid_grant: the subject token was itself exchanged: it cannot be exchanged again',
		]);
	});

	it('is invalid_grant for a deactivated subject user', async () => {
		const env = await wireExchange();
		const { token } = await env.issue();
		await env.auth.setActive(env.owner, false);
		const { response, answer } = await exchangeOf(env, token);
		expect(response.status).toBe(400);
		expect(answer.error).toBe('invalid_grant');
		expect(env.errors).toEqual([
			'invalid_grant: the subject token is unknown, expired or revoked',
		]);
	});
});
