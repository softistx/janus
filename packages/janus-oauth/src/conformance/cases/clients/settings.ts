import {
	CLIENT_CREDENTIALS_GRANT,
	DEVICE_GRANT,
	TOKEN_EXCHANGE_GRANT,
} from '../../../store/types';
import { equal } from '../../assert';
import { clientOf, hashOf } from '../../fixtures';
import type { OAuthStoreCase } from '../../types';

const group = 'clients';

export const clientSettingCases: readonly OAuthStoreCase[] = [
	{
		id: 'clients.grantTypesRoundTrip',
		group,
		name: 'answers the grant types of a client exactly as written: the order, an empty list, and an absent one stays absent',
		async run({ store }) {
			const lists = [
				[DEVICE_GRANT],
				['authorization_code'],
				['refresh_token', DEVICE_GRANT],
				[TOKEN_EXCHANGE_GRANT],
				['authorization_code', TOKEN_EXCHANGE_GRANT],
				[CLIENT_CREDENTIALS_GRANT],
				[],
			] as const;
			for (const grantTypes of lists) {
				await store.upsertClient(clientOf({ grantTypes }));
				equal(
					(await store.findClient('client-1'))?.grantTypes,
					grantTypes,
					`findClient answers grantTypes ${JSON.stringify(grantTypes)} as written`,
				);
			}
			// The enforced default depends on it: an absent list must not come back as [].
			await store.upsertClient(clientOf());
			equal(
				(await store.findClient('client-1'))?.grantTypes,
				undefined,
				'a client upserted without grantTypes has none',
			);
		},
	},
	{
		id: 'clients.requirePushedAuthorizationRequestsRoundTrip',
		group,
		name: 'answers the pushed-request flag of a client as written: true, false, and an absent one stays absent',
		async run({ store }) {
			for (const flag of [true, false]) {
				await store.upsertClient(
					clientOf({ requirePushedAuthorizationRequests: flag }),
				);
				equal(
					(await store.findClient('client-1'))
						?.requirePushedAuthorizationRequests,
					flag,
					`findClient answers requirePushedAuthorizationRequests ${flag} as written`,
				);
			}
			await store.upsertClient(clientOf());
			equal(
				(await store.findClient('client-1'))
					?.requirePushedAuthorizationRequests,
				undefined,
				'a client upserted without the flag has none, not false',
			);
		},
	},
	{
		id: 'clients.credentialScopesRoundTrip',
		group,
		name: 'answers the client credentials scopes of a client as written: the order, an empty list, and an absent one stays absent',
		async run({ store }) {
			await store.upsertClient(
				clientOf({
					grantTypes: [CLIENT_CREDENTIALS_GRANT],
					allowedScopes: ['write', 'read'],
					defaultScopes: [],
				}),
			);
			const found = await store.findClient('client-1');
			equal(
				found?.allowedScopes,
				['write', 'read'],
				'allowedScopes as written',
			);
			equal(found?.defaultScopes, [], 'an empty defaultScopes stays empty');
			await store.upsertClient(clientOf());
			const bare = await store.findClient('client-1');
			equal(
				bare?.allowedScopes,
				undefined,
				'an absent allowedScopes stays absent',
			);
			equal(
				bare?.defaultScopes,
				undefined,
				'an absent defaultScopes stays absent',
			);
		},
	},
	{
		id: 'clients.confidentialRoundTrip',
		group,
		name: 'answers a confidential client as written, its secret hash and auth method included, and a public one without either',
		async run({ store }) {
			const confidential = clientOf({
				id: 'confidential',
				tokenEndpointAuthMethod: 'client_secret_basic',
				secretHash: hashOf('a client secret'),
			});
			const open = clientOf({ id: 'open', tokenEndpointAuthMethod: 'none' });
			const bare = clientOf({ id: 'bare' });
			for (const client of [confidential, open, bare]) {
				await store.upsertClient(client);
			}
			equal(
				await store.findClient('confidential'),
				confidential,
				'findClient answers tokenEndpointAuthMethod and secretHash as written',
			);
			equal(
				await store.findClient('open'),
				open,
				'findClient keeps tokenEndpointAuthMethod none',
			);
			equal(
				await store.findClient('bare'),
				bare,
				'findClient adds neither key to a client written without them',
			);
		},
	},
	{
		id: 'clients.dpopBoundAccessTokensRoundTrip',
		group,
		name: 'answers the DPoP flag of a client as written: true, false, and an absent one stays absent',
		async run({ store }) {
			for (const flag of [true, false]) {
				await store.upsertClient(clientOf({ dpopBoundAccessTokens: flag }));
				equal(
					(await store.findClient('client-1'))?.dpopBoundAccessTokens,
					flag,
					`findClient answers dpopBoundAccessTokens ${flag} as written`,
				);
			}
			await store.upsertClient(clientOf());
			equal(
				(await store.findClient('client-1'))?.dpopBoundAccessTokens,
				undefined,
				'a client upserted without the flag has none, not false',
			);
		},
	},
];
