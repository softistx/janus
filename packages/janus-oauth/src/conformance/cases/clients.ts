import {
	CLIENT_CREDENTIALS_GRANT,
	DEVICE_GRANT,
	TOKEN_EXCHANGE_GRANT,
} from '../../store/types';
import { equal, ok } from '../assert';
import { at, clientOf, hashOf } from '../fixtures';
import type { OAuthStoreCase } from '../types';

const group = 'clients';

export const clientCases: readonly OAuthStoreCase[] = [
	{
		id: 'clients.roundTrip',
		group,
		name: 'answers a client as written: strings exactly, redirect URIs in order, dates to the millisecond',
		async run({ store }) {
			const client = clientOf({
				source: 'metadata',
				expiresAt: at(86_400_000),
			});
			await store.upsertClient(client);
			const found = await store.findClient(client.id);
			equal(found, client, 'findClient answers the client as written');
			ok(
				found?.createdAt instanceof Date && found.expiresAt instanceof Date,
				'findClient: createdAt and expiresAt are Dates, not strings or numbers',
			);
		},
	},
	{
		id: 'clients.postLogoutRedirectUrisRoundTrip',
		group,
		name: 'answers the post-logout redirect URIs of a client exactly as written: the order, an empty list, and an absent one stays absent',
		async run({ store }) {
			const lists = [
				['https://app.example.test/out'],
				['https://b.example.test/out', 'https://a.example.test/out'],
				[],
			] as const;
			for (const postLogoutRedirectUris of lists) {
				await store.upsertClient(clientOf({ postLogoutRedirectUris }));
				equal(
					(await store.findClient('client-1'))?.postLogoutRedirectUris,
					postLogoutRedirectUris,
					`findClient answers ${JSON.stringify(postLogoutRedirectUris)} as written`,
				);
			}
			await store.upsertClient(clientOf());
			const found = await store.findClient('client-1');
			equal(
				found !== null && 'postLogoutRedirectUris' in found,
				false,
				'a client upserted without them has none (no key)',
			);
		},
	},
	{
		id: 'clients.backchannelLogoutRoundTrip',
		group,
		name: 'answers the back-channel logout URI and its session flag of a client as written (false stays false), and absent ones stay absent',
		async run({ store }) {
			const written = [
				{
					backchannelLogoutUri: 'https://app.example.test/backchannel',
					backchannelLogoutSessionRequired: true,
				},
				{
					backchannelLogoutUri: 'https://app.example.test/backchannel',
					backchannelLogoutSessionRequired: false,
				},
				{ backchannelLogoutUri: 'https://app.example.test/backchannel' },
			] as const;
			for (const fields of written) {
				await store.upsertClient(clientOf(fields));
				const found = await store.findClient('client-1');
				equal(
					found?.backchannelLogoutUri,
					fields.backchannelLogoutUri,
					'findClient answers the URI as written',
				);
				equal(
					found?.backchannelLogoutSessionRequired,
					'backchannelLogoutSessionRequired' in fields
						? fields.backchannelLogoutSessionRequired
						: undefined,
					'findClient answers the session flag as written',
				);
			}
			await store.upsertClient(clientOf());
			const found = await store.findClient('client-1');
			equal(
				found !== null &&
					('backchannelLogoutUri' in found ||
						'backchannelLogoutSessionRequired' in found),
				false,
				'a client upserted without them has none (no key)',
			);
		},
	},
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
		id: 'clients.absent',
		group,
		name: 'answers null for a client that does not exist',
		async run({ store }) {
			equal(await store.findClient('nobody'), null, 'findClient of a stranger');
		},
	},
	{
		id: 'clients.upsertReplaces',
		group,
		name: 'replaces the client with the same id, whole',
		async run({ store }) {
			await store.upsertClient(clientOf());
			const next = clientOf({
				name: 'Renamed',
				redirectUris: ['https://app.example.com/other'],
			});
			await store.upsertClient(next);
			equal(await store.findClient(next.id), next, 'upsertClient replaces');
		},
	},
	{
		id: 'clients.delete',
		group,
		name: 'deletes a client and answers true, then false',
		async run({ store }) {
			await store.upsertClient(clientOf());
			equal(await store.deleteClient('client-1'), true, 'first deleteClient');
			equal(await store.findClient('client-1'), null, 'findClient after');
			equal(await store.deleteClient('client-1'), false, 'second deleteClient');
		},
	},
	{
		id: 'clients.isolated',
		group,
		name: 'keeps clients apart by id',
		async run({ store }) {
			await store.upsertClient(clientOf({ id: 'a', name: 'A' }));
			await store.upsertClient(clientOf({ id: 'b', name: 'B' }));
			equal((await store.findClient('a'))?.name, 'A', 'client a');
			equal((await store.findClient('b'))?.name, 'B', 'client b');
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
