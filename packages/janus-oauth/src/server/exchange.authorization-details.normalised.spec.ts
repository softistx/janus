import { describe, expect, it } from 'bun:test';
import { z } from 'zod';
import { refused, resource, tokenRequest } from '../../test/flow';
import {
	consented,
	detailsSetup,
	wire,
} from './authorization-details.fixtures';

// Not strict, and it fills a default: the stored detail is not the raw one.
const schema = z.object({
	type: z.literal('payment'),
	amount: z.number(),
	currency: z.string().default('EUR'),
});

const raw = { type: 'payment', amount: 5, note: 'dropped by the schema' };

const normalisedSetup = () =>
	detailsSetup({
		resources: {
			[resource]: {
				scopes: ['read'],
				authorizationDetails: { payment: { schema } },
			},
		},
	});

describe('the details asked at the token endpoint are normalised like /authorize', () => {
	it('accepts the raw details sent at /authorize, schema defaults and stripped keys included', async () => {
		const env = await normalisedSetup();
		const { code } = await consented(env, { details: [raw] });
		const answer = await env.oauth.exchange(
			tokenRequest(code, { authorization_details: wire(raw) }),
		);
		expect(answer.authorization_details).toEqual([
			{ type: 'payment', amount: 5, currency: 'EUR' },
		]);
	});

	it('refuses an undeclared type without spending the code', async () => {
		const env = await normalisedSetup();
		const { code } = await consented(env, { details: [raw] });
		expect(
			await refused(
				env.oauth.exchange(
					tokenRequest(code, {
						authorization_details: wire({ type: 'account', identifier: 'x' }),
					}),
				),
			),
		).toMatchObject({ code: 'invalid_authorization_details' });
		expect(await env.oauth.exchange(tokenRequest(code))).toHaveProperty(
			'access_token',
		);
	});

	it('refuses a schema-invalid detail without spending the code', async () => {
		const env = await normalisedSetup();
		const { code } = await consented(env, { details: [raw] });
		expect(
			await refused(
				env.oauth.exchange(
					tokenRequest(code, {
						authorization_details: wire({ type: 'payment', amount: 'five' }),
					}),
				),
			),
		).toMatchObject({ code: 'invalid_authorization_details' });
		expect(await env.oauth.exchange(tokenRequest(code))).toHaveProperty(
			'access_token',
		);
	});

	it('refuses a malformed parameter without spending the code', async () => {
		const env = await normalisedSetup();
		const { code } = await consented(env, { details: [raw] });
		expect(
			await refused(
				env.oauth.exchange(tokenRequest(code, { authorization_details: '{' })),
			),
		).toMatchObject({ code: 'invalid_authorization_details' });
		expect(await env.oauth.exchange(tokenRequest(code))).toHaveProperty(
			'access_token',
		);
	});
});
