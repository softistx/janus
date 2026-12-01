import { equal } from '../../assert';
import { clientOf } from '../../fixtures';
import type { OAuthStoreCase } from '../../types';

const group = 'clients';

export const clientUriCases: readonly OAuthStoreCase[] = [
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
];
