import { describe, expect, it } from 'bun:test';
import { query, refused, setup } from '../../test/flow';
import {
	account,
	detailsSetup,
	payment,
	plainId,
	refund,
	wire,
} from './authorization-details.fixtures';
import type { OAuthError } from './errors';

const asked = (details: string, extra = {}) =>
	query({ authorization_details: details, ...extra });

describe('authorize with authorization_details (RFC 9396)', () => {
	it('records the validated details and shows them on the view', async () => {
		const { oauth, store } = await detailsSetup();
		const view = await oauth.authorize(asked(wire(payment, account)));
		expect(view.authorizationDetails).toEqual([payment, account]);
		expect(view.scopes).toEqual(['read', 'write']);
		expect(
			(await store.findAuthorizationRequest(view.requestId))
				?.authorizationDetails,
		).toEqual([payment, account]);
		expect((await oauth.request(view.requestId))?.authorizationDetails).toEqual(
			[payment, account],
		);
	});

	it('answers [] on the view, and stores no field, when there are none', async () => {
		const { oauth, store } = await detailsSetup();
		const view = await oauth.authorize(query());
		expect(view.authorizationDetails).toEqual([]);
		const record = await store.findAuthorizationRequest(view.requestId);
		expect('authorizationDetails' in (record ?? {})).toBe(false);
	});

	it('removes repeats, compared canonically, and keeps the request order', async () => {
		const { oauth } = await detailsSetup();
		const reordered = '{"currency":"EUR","amount":12.5,"type":"payment"}';
		const view = await oauth.authorize(
			asked(
				`[${JSON.stringify(account)},${JSON.stringify(payment)},${reordered}]`,
			),
		);
		expect(view.authorizationDetails).toEqual([account, payment]);
	});

	it('the view is a copy: changing it changes nothing stored', async () => {
		const { oauth } = await detailsSetup();
		const view = await oauth.authorize(asked(wire(payment)));
		(view.authorizationDetails[0] as unknown as { amount: number }).amount =
			9999;
		expect((await oauth.request(view.requestId))?.authorizationDetails).toEqual(
			[payment],
		);
	});

	describe('refusals, redirected with state and iss', () => {
		const redirected = async (details: string, extra = {}) => {
			const { oauth } = await detailsSetup();
			const error = (await refused(
				oauth.authorize(asked(details, extra)),
			)) as OAuthError;
			expect(error.redirectTo).toBeString();
			expect(new URL(error.redirectTo ?? '').searchParams.get('state')).toBe(
				'xyz',
			);
			return error;
		};

		it('a type the resource does not declare', async () => {
			expect(await redirected(wire({ type: 'transfer' }))).toMatchObject({
				code: 'invalid_authorization_details',
				message:
					'authorization_details[0].type is not offered for this resource',
			});
		});

		it('a detail that fails its type schema, without echoing a value', async () => {
			const error = await redirected(wire({ ...payment, amount: -1 }));
			expect(error).toMatchObject({
				code: 'invalid_authorization_details',
				message:
					"authorization_details[0] does not match its type's schema (1 issue)",
			});
			expect(error.redirectTo).not.toContain('-1');
		});

		it('locations other than the request resource', async () => {
			expect(
				await redirected(
					wire({ ...payment, locations: ['https://elsewhere.example.test'] }),
				),
			).toMatchObject({
				message:
					"authorization_details[0].locations must be exactly the request's resource",
			});
		});

		it('malformed JSON and a non-array', async () => {
			expect(await redirected('{nope')).toMatchObject({
				message: 'authorization_details is not valid JSON',
			});
			expect(await redirected('{}')).toMatchObject({
				message: 'authorization_details must be a non-empty JSON array',
			});
		});

		it('more than 4 KiB: the /authorize cap, which /par does not have', async () => {
			const big = wire({ ...payment, note: 'x'.repeat(4100) });
			expect(await redirected(big)).toMatchObject({
				code: 'invalid_authorization_details',
				message: 'authorization_details is longer than 4096 bytes',
			});
		});

		it('a client that never opted in to the type', async () => {
			const { oauth } = await detailsSetup();
			const error = (await refused(
				oauth.authorize(asked(wire(payment), { client_id: plainId })),
			)) as OAuthError;
			expect(error).toMatchObject({
				code: 'invalid_authorization_details',
				message: 'authorization_details[0].type is not one this client may use',
			});
			expect(error.redirectTo).toBeString();
		});

		it('a repeated parameter', async () => {
			const { oauth } = await detailsSetup();
			const params = new URLSearchParams(
				Object.entries(query()) as [string, string][],
			);
			params.append('authorization_details', wire(payment));
			params.append('authorization_details', wire(account));
			expect(await refused(oauth.authorize(params))).toMatchObject({
				code: 'invalid_authorization_details',
				message: 'authorization_details is repeated',
			});
		});
	});

	it('is invalid_request on a server where no resource declares a type', async () => {
		const { oauth, ready } = setup();
		await ready;
		const error = (await refused(
			oauth.authorize(asked(wire(payment))),
		)) as OAuthError;
		expect(error).toMatchObject({
			code: 'invalid_request',
			message: 'authorization_details is not supported by this server',
		});
		expect(error.redirectTo).toBeString();
	});

	describe('scopes and details together (D4)', () => {
		it('a request with details and no scope is allowed', async () => {
			const { oauth } = await detailsSetup({}, []);
			const view = await oauth.authorize(
				asked(wire(payment), { scope: undefined }),
			);
			expect(view.scopes).toEqual([]);
			expect(view.authorizationDetails).toEqual([payment]);
		});

		it('a request with neither is invalid_scope, naming both when the resource declares types', async () => {
			const { oauth } = await detailsSetup();
			expect(
				await refused(oauth.authorize(query({ scope: undefined }))),
			).toMatchObject({
				code: 'invalid_scope',
				message:
					'scope or authorization_details is required: ask for at least one scope this resource offers, or an authorization detail',
			});
		});

		it('keeps the old text on a resource that declares no type', async () => {
			const { oauth, ready } = setup();
			await ready;
			expect(
				await refused(oauth.authorize(query({ scope: undefined }))),
			).toMatchObject({
				message:
					'scope is required: ask for at least one scope this resource offers',
			});
		});

		it('an unknown scope is still refused beside details', async () => {
			const { oauth } = await detailsSetup();
			expect(
				await refused(oauth.authorize(asked(wire(payment), { scope: 'nope' }))),
			).toMatchObject({ code: 'invalid_scope' });
		});
	});

	it('two distinct payments are two details', async () => {
		const { oauth } = await detailsSetup();
		expect(
			(await oauth.authorize(asked(wire(payment, refund))))
				.authorizationDetails,
		).toHaveLength(2);
	});

	it('throws a TypeError naming the store when it drops the details of a request', async () => {
		const { oauth, store } = await detailsSetup();
		const insert = store.insertAuthorizationRequest.bind(store);
		store.insertAuthorizationRequest = (record) => {
			const { authorizationDetails: _dropped, ...rest } = record;
			return insert(rest);
		};
		const failure = refused(oauth.authorize(asked(wire(payment))));
		const error = (await failure) as Error;
		expect(error).toBeInstanceOf(TypeError);
		expect(error.message).toMatch(
			/the store \(.*\) did not keep the authorizationDetails of an authorization request/,
		);
		expect(error.message).not.toContain('12.5');
	});
});
