import { describe, expect, it } from 'bun:test';
import { ada, codeOf, query, refused } from '../../test/flow';
import { hashOAuthSecret } from '../secrets';
import {
	account,
	detailsSetup,
	payment,
	refund,
	wire,
} from './authorization-details.fixtures';

const asked = (details: string, extra = {}) =>
	query({ authorization_details: details, ...extra });

describe('consent with authorization details (RFC 9396)', () => {
	it('allows all of them by default: the code and the grant hold them', async () => {
		const { oauth, store, auth, clock } = await detailsSetup();
		const user = await auth.create(ada);
		const { requestId } = await oauth.authorize(asked(wire(payment, account)));
		const { redirectTo, grantId } = await oauth.approve(user, requestId);
		expect((await store.findGrant(grantId))?.authorizationDetails).toEqual([
			payment,
			account,
		]);
		const consumed = await store.consumeOAuthCode(
			hashOAuthSecret(codeOf(redirectTo)),
			clock.now(),
		);
		expect(consumed).toMatchObject({
			status: 'consumed',
			code: { authorizationDetails: [payment, account] },
		});
	});

	it('allows a subset, element by element, in the request order', async () => {
		const { oauth, store, auth } = await detailsSetup();
		const user = await auth.create(ada);
		const { requestId } = await oauth.authorize(
			asked(wire(payment, refund, account)),
		);
		const { grantId } = await oauth.approve(user, requestId, {
			authorizationDetails: [account, refund],
		});
		expect((await store.findGrant(grantId))?.authorizationDetails).toEqual([
			refund,
			account,
		]);
	});

	it('compares canonically: a reordered copy is the detail asked for', async () => {
		const { oauth, store, auth } = await detailsSetup();
		const user = await auth.create(ada);
		const { requestId } = await oauth.authorize(asked(wire(payment)));
		const reordered = { currency: 'EUR', amount: 12.5, type: 'payment' };
		const { grantId } = await oauth.approve(user, requestId, {
			authorizationDetails: [reordered],
		});
		expect((await store.findGrant(grantId))?.authorizationDetails).toEqual([
			payment,
		]);
	});

	it('refuses a detail that was not asked for or was changed, and the request stays pending', async () => {
		const { oauth, auth } = await detailsSetup();
		const user = await auth.create(ada);
		const { requestId } = await oauth.authorize(asked(wire(payment)));
		for (const other of [
			account,
			{ ...payment, amount: 99999 },
			{ ...payment, extra: 1 },
		]) {
			expect(
				await refused(
					oauth.approve(user, requestId, { authorizationDetails: [other] }),
				),
			).toMatchObject({
				code: 'invalid_authorization_details',
				redirectTo: undefined,
				message:
					'a detail was not asked for: a user may allow fewer details, never more or other ones',
			});
		}
		expect(await oauth.request(requestId)).not.toBeNull();
	});

	it('refuses details when the request asked for none', async () => {
		const { oauth, auth } = await detailsSetup();
		const user = await auth.create(ada);
		const { requestId } = await oauth.authorize(query());
		expect(
			await refused(
				oauth.approve(user, requestId, { authorizationDetails: [payment] }),
			),
		).toMatchObject({ code: 'invalid_authorization_details' });
	});

	it('stores no field when the consent allows no detail', async () => {
		const { oauth, store, auth } = await detailsSetup();
		const user = await auth.create(ada);
		const { requestId } = await oauth.authorize(asked(wire(payment)));
		const { grantId } = await oauth.approve(user, requestId, {
			authorizationDetails: [],
		});
		const grant = await store.findGrant(grantId);
		expect('authorizationDetails' in (grant ?? {})).toBe(false);
	});

	describe('an empty consent (D4)', () => {
		it('details alone are a live consent', async () => {
			const { oauth, store, auth } = await detailsSetup({}, []);
			const user = await auth.create(ada);
			const { requestId } = await oauth.authorize(
				asked(wire(payment), { scope: undefined }),
			);
			const { grantId } = await oauth.approve(user, requestId);
			expect(await store.findGrant(grantId)).toMatchObject({
				scopes: [],
				authorizationDetails: [payment],
			});
		});

		it('allowing neither scopes nor details is invalid_scope, and names both', async () => {
			const { oauth, auth } = await detailsSetup();
			const user = await auth.create(ada);
			const { requestId } = await oauth.authorize(asked(wire(payment)));
			expect(
				await refused(
					oauth.approve(user, requestId, {
						scopes: [],
						authorizationDetails: [],
					}),
				),
			).toMatchObject({
				code: 'invalid_scope',
				message:
					'allow at least one scope or authorization detail, or deny the request',
			});
			expect(await oauth.request(requestId)).not.toBeNull();
		});

		it('allowing no scope is fine while a detail stands', async () => {
			const { oauth, store, auth } = await detailsSetup();
			const user = await auth.create(ada);
			const { requestId } = await oauth.authorize(asked(wire(payment)));
			const { grantId } = await oauth.approve(user, requestId, { scopes: [] });
			expect(await store.findGrant(grantId)).toMatchObject({
				scopes: [],
				authorizationDetails: [payment],
			});
		});

		it('keeps the old text when the request asked for no detail', async () => {
			const { oauth, auth } = await detailsSetup();
			const user = await auth.create(ada);
			const { requestId } = await oauth.authorize(query());
			expect(
				await refused(oauth.approve(user, requestId, { scopes: [] })),
			).toMatchObject({
				message: 'allow at least one scope, or deny the request',
			});
		});
	});

	describe('a request that asked for no details keeps the standing ones', () => {
		for (const [name, options] of [
			['omitted', {}],
			['[]', { authorizationDetails: [] }],
		] as const) {
			it(`a scope-only re-consent with authorizationDetails ${name} keeps the grant's details and revokes nothing`, async () => {
				const { oauth, store, auth } = await detailsSetup();
				const user = await auth.create(ada);
				const first = await oauth.authorize(asked(wire(payment)));
				const { grantId } = await oauth.approve(user, first.requestId);
				const again = await oauth.authorize(query());
				const second = await oauth.approve(user, again.requestId, options);
				expect(second.grantId).toBe(grantId);
				const grant = await store.findGrant(grantId);
				expect(grant?.authorizationDetails).toEqual([payment]);
				expect(grant?.revokedAt).toBeNull();
			});
		}
	});
});
