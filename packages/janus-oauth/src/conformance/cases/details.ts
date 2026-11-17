import { equal } from '../assert';
import {
	awkwardDetails,
	keepsDetails,
	lacksDetails,
	scribble,
} from '../details-fixtures';
import { at, clientOf, codeOf, hashOf, requestOf } from '../fixtures';
import type { OAuthStoreCase } from '../types';

/**
 * The RFC 9396 authorization details on a request, a code and a client: kept
 * as written (awkward keys, order and nesting), deep-copied on write and on
 * read, and absent when there were none.
 */
export const detailsCases: readonly OAuthStoreCase[] = [
	{
		id: 'requests.authorizationDetailsRoundTrip',
		group: 'requests',
		name: 'answers the authorization details of a request as written, deep-copied, and none when it had none',
		async run({ store }) {
			const details = awkwardDetails();
			const request = requestOf({
				id: 'req-details',
				authorizationDetails: details,
			});
			await store.insertAuthorizationRequest(request);
			scribble(details);
			const read = () => store.findAuthorizationRequest(request.id);
			await keepsDetails(
				read,
				awkwardDetails(),
				'findAuthorizationRequest (after the caller changed what it wrote)',
			);
			equal(
				await store.consumeAuthorizationRequest(request.id, at(0)),
				{ ...request, authorizationDetails: awkwardDetails() },
				'consumeAuthorizationRequest answers the request with its details',
			);
			const plain = requestOf({ id: 'req-no-details' });
			await store.insertAuthorizationRequest(plain);
			lacksDetails(
				await store.findAuthorizationRequest(plain.id),
				'a request without details',
			);
		},
	},
	{
		id: 'codes.authorizationDetailsRoundTrip',
		group: 'codes',
		name: 'answers the authorization details of a code as written, on a replay too, deep-copied, and none when it had none',
		async run({ store }) {
			const details = awkwardDetails();
			const code = codeOf({ authorizationDetails: details });
			await store.insertOAuthCode(code);
			scribble(details);
			const first = await store.consumeOAuthCode(code.codeHash, at(0));
			equal(
				first.status === 'consumed' ? first.code.authorizationDetails : 'x',
				awkwardDetails(),
				'consumeOAuthCode answers the details as written',
			);
			if (first.status === 'consumed')
				scribble(first.code.authorizationDetails ?? []);
			const replay = await store.consumeOAuthCode(code.codeHash, at(1_000));
			equal(
				replay.status === 'replayed'
					? replay.code.authorizationDetails
					: 'not replayed',
				awkwardDetails(),
				'a replay still carries them, whatever the caller changed',
			);
			const plain = codeOf({ codeHash: hashOf('code-no-details') });
			await store.insertOAuthCode(plain);
			const taken = await store.consumeOAuthCode(plain.codeHash, at(0));
			lacksDetails(
				taken.status === 'consumed' ? taken.code : null,
				'a code without details',
			);
		},
	},
	{
		id: 'clients.authorizationDetailsTypesRoundTrip',
		group: 'clients',
		name: 'answers the authorization details types of a client exactly as written: the order, an empty list, and an absent one stays absent',
		async run({ store }) {
			const lists = [
				['payment'],
				['payment', 'file', 'Ｒ-ÿ:type.v1'],
				['file', 'payment'],
				[],
			] as const;
			for (const authorizationDetailsTypes of lists) {
				await store.upsertClient(clientOf({ authorizationDetailsTypes }));
				equal(
					(await store.findClient('client-1'))?.authorizationDetailsTypes,
					authorizationDetailsTypes,
					`findClient answers ${JSON.stringify(authorizationDetailsTypes)} as written`,
				);
			}
			// An absent list means no type may be used: it must not come back as [].
			await store.upsertClient(clientOf());
			lacksDetailsTypes(await store.findClient('client-1'));
		},
	},
];

function lacksDetailsTypes(client: object | null): void {
	equal(
		client !== null && 'authorizationDetailsTypes' in client,
		false,
		'a client upserted without types has none (no key)',
	);
}
