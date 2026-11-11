import { equal } from '../assert';
import { at, requestOf } from '../fixtures';
import type { OAuthStoreCase } from '../types';

const group = 'requests';

export const requestCases: readonly OAuthStoreCase[] = [
	{
		id: 'requests.roundTrip',
		group,
		name: 'answers a pending request as written, a null state included',
		async run({ store }) {
			const request = requestOf();
			const bare = requestOf({ id: 'req-2', state: null });
			await store.insertAuthorizationRequest(request);
			await store.insertAuthorizationRequest(bare);
			equal(
				await store.findAuthorizationRequest(request.id),
				request,
				'findAuthorizationRequest answers the request as written',
			);
			equal(
				await store.findAuthorizationRequest(bare.id),
				bare,
				'findAuthorizationRequest keeps a null state null',
			);
			equal(
				await store.findAuthorizationRequest('nobody'),
				null,
				'findAuthorizationRequest of a stranger',
			);
		},
	},
	{
		id: 'requests.insertIdempotent',
		group,
		name: 'writes nothing when a request with this id exists',
		async run({ store }) {
			const request = requestOf();
			await store.insertAuthorizationRequest(request);
			await store.insertAuthorizationRequest(requestOf({ state: 'other' }));
			equal(
				await store.findAuthorizationRequest(request.id),
				request,
				'insertAuthorizationRequest keeps the first',
			);
		},
	},
	{
		id: 'requests.consumeOnce',
		group,
		name: 'hands a request over once: the record, then null',
		async run({ store }) {
			const request = requestOf();
			await store.insertAuthorizationRequest(request);
			equal(
				await store.consumeAuthorizationRequest(request.id, at(0)),
				request,
				'first consumeAuthorizationRequest',
			);
			equal(
				await store.consumeAuthorizationRequest(request.id, at(0)),
				null,
				'second consumeAuthorizationRequest',
			);
			equal(
				await store.findAuthorizationRequest(request.id),
				null,
				'findAuthorizationRequest after consume',
			);
		},
	},
	{
		id: 'requests.consumeConcurrent',
		group,
		name: 'hands a request to exactly one of concurrent consumers',
		async run({ store }) {
			const request = requestOf();
			await store.insertAuthorizationRequest(request);
			const answers = await Promise.all(
				Array.from({ length: 8 }, () =>
					store.consumeAuthorizationRequest(request.id, at(0)),
				),
			);
			equal(
				answers.filter((one) => one !== null).length,
				1,
				'how many of 8 concurrent consumers got the request',
			);
		},
	},
	{
		id: 'requests.consumeLapsed',
		group,
		name: 'answers null for a request that lapsed at or before now',
		async run({ store }) {
			const request = requestOf({ expiresAt: at(1_000) });
			await store.insertAuthorizationRequest(request);
			equal(
				await store.consumeAuthorizationRequest(request.id, at(1_000)),
				null,
				'consumeAuthorizationRequest at the instant it lapses',
			);
		},
	},
	{
		id: 'requests.nonceRoundTrip',
		group,
		name: 'answers the nonce of a request as written, and none when it had none',
		async run({ store }) {
			const withNonce = requestOf({ id: 'req-nonce', nonce: 'n-0S6_WzA2Mj' });
			await store.insertAuthorizationRequest(withNonce);
			equal(
				await store.findAuthorizationRequest(withNonce.id),
				withNonce,
				'findAuthorizationRequest answers the nonce',
			);
			const taken = await store.consumeAuthorizationRequest(
				withNonce.id,
				at(0),
			);
			equal(taken, withNonce, 'consumeAuthorizationRequest answers the nonce');
		},
	},
];
