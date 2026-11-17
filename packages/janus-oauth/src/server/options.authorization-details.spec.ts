import { describe, expect, it } from 'bun:test';
import { z } from 'zod';
import { issuer, resource, setup } from '../../test/flow';
import { createOAuthServer } from './create';

const schema = z.object({ type: z.literal('payment') });

describe('resources[url].authorizationDetails', () => {
	const base = () => {
		const { auth, store } = setup();
		return { auth, store, issuer };
	};

	it('lists the declared types, sorted and across resources, on the server', () => {
		const oauth = createOAuthServer({
			...base(),
			resources: {
				[resource]: {
					scopes: ['read'],
					authorizationDetails: { payment: { schema }, account: { schema } },
				},
				'https://api.example.test/other': {
					scopes: ['read'],
					authorizationDetails: { payment: { schema }, audit: { schema } },
				},
			},
		});
		expect(oauth.authorizationDetailsTypes).toEqual([
			'account',
			'audit',
			'payment',
		]);
	});

	it('lists none when no resource declares a type, an empty object included', () => {
		expect(setup().oauth.authorizationDetailsTypes).toEqual([]);
		const oauth = createOAuthServer({
			...base(),
			resources: { [resource]: { scopes: ['read'], authorizationDetails: {} } },
		});
		expect(oauth.authorizationDetailsTypes).toEqual([]);
	});

	it('allows empty scopes only when the resource declares a type', () => {
		expect(() =>
			createOAuthServer({
				...base(),
				resources: {
					[resource]: {
						scopes: [],
						authorizationDetails: { payment: { schema } },
					},
				},
			}),
		).not.toThrow();
		expect(() =>
			createOAuthServer({
				...base(),
				resources: { [resource]: { scopes: [], authorizationDetails: {} } },
			}),
		).toThrow(/scopes is empty/);
		expect(() =>
			createOAuthServer({
				...base(),
				resources: { [resource]: { scopes: [] } },
			}),
		).toThrow(/scopes is empty/);
	});

	it('refuses a declaration that is not a Standard Schema, or a bad type name', () => {
		const resources = (authorizationDetails: unknown) => ({
			[resource]: {
				scopes: ['read'],
				authorizationDetails: authorizationDetails as never,
			},
		});
		for (const bad of [
			{ payment: {} },
			{ payment: { schema: {} } },
			{ payment: { schema: { '~standard': {} } } },
			{ payment: null },
			{ '': { schema } },
			{ [`${'a'.repeat(65)}`]: { schema } },
			'payment',
			null,
		]) {
			expect(() =>
				createOAuthServer({ ...base(), resources: resources(bad) }),
			).toThrow(TypeError);
		}
	});

	it('copies the declaration: a later change to the options changes nothing', async () => {
		const declared: Record<string, { schema: typeof schema }> = {
			payment: { schema },
		};
		const oauth = createOAuthServer({
			...base(),
			resources: {
				[resource]: { scopes: ['read'], authorizationDetails: declared },
			},
		});
		declared['transfer'] = { schema };
		expect(oauth.authorizationDetailsTypes).toEqual(['payment']);
	});
});
