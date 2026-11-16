import { describe, expect, it } from 'bun:test';
import { z } from 'zod';
import { refused, resource, setup } from '../../test/flow';
import { describeDocument } from '../registration/document';
import { ClientMetadataError } from '../registration/errors';

const schema = z.object({ type: z.literal('payment') });
const declaring = () =>
	setup({
		resources: {
			[resource]: {
				scopes: ['read'],
				authorizationDetails: { payment: { schema } },
			},
		},
		registration: { dynamic: 'open' },
	});
const callback = 'https://client.example.test/callback';

describe('clients and authorization details types (RFC 9396 §10.2)', () => {
	it('stores the types a created client lists, without repeats', async () => {
		const { oauth, store } = declaring();
		const created = await oauth.createClient({
			name: 'Bank app',
			redirectUris: [callback],
			authorizationDetailsTypes: ['payment', 'payment'],
		});
		expect(
			(await store.findClient(created.client.id))?.authorizationDetailsTypes,
		).toEqual(['payment']);
	});

	it('leaves the field out when none is listed: no key, never []', async () => {
		const { oauth, store } = declaring();
		for (const authorizationDetailsTypes of [undefined, []]) {
			const created = await oauth.createClient({
				name: 'Plain app',
				redirectUris: [callback],
				...(authorizationDetailsTypes === undefined
					? {}
					: { authorizationDetailsTypes }),
			});
			const record = await store.findClient(created.client.id);
			expect('authorizationDetailsTypes' in (record ?? {})).toBe(false);
		}
	});

	it('throws a TypeError for a type no resource declares', async () => {
		const { oauth } = declaring();
		await expect(
			oauth.createClient({
				name: 'Bank app',
				redirectUris: [callback],
				authorizationDetailsTypes: ['transfer'],
			}),
		).rejects.toThrow(/lists a type no resource declares/);
	});

	it('throws a TypeError for every type when the server declares none', async () => {
		const { oauth } = setup();
		await expect(
			oauth.createClient({
				name: 'Bank app',
				redirectUris: [callback],
				authorizationDetailsTypes: ['payment'],
			}),
		).rejects.toThrow(TypeError);
	});

	it('throws a TypeError for a list that is not strings', async () => {
		const { oauth } = declaring();
		await expect(
			oauth.createClient({
				name: 'Bank app',
				redirectUris: [callback],
				authorizationDetailsTypes: [1] as never,
			}),
		).rejects.toThrow(/list of strings/);
	});

	it('is refused by dynamic registration, with invalid_client_metadata', async () => {
		const { oauth, store } = declaring();
		const error = await refused(
			oauth.registerClient({
				client_name: 'Bank app',
				redirect_uris: [callback],
				authorization_details_types: ['payment'],
			}),
		);
		expect(error).toMatchObject({ code: 'invalid_client_metadata' });
		expect((error as Error).message).toContain('authorization_details_types');
		expect(await store.findClient('anything')).toBeNull();
	});

	it('is refused by a client metadata document', () => {
		const url = 'https://app.example/oauth/client.json';
		const document = {
			client_id: url,
			redirect_uris: ['https://app.example/callback'],
			authorization_details_types: ['payment'],
		};
		expect(() => describeDocument(url, document, 'app.example')).toThrow(
			ClientMetadataError,
		);
		const { authorization_details_types: _, ...without } = document;
		expect(describeDocument(url, without, 'app.example').redirectUris).toEqual([
			'https://app.example/callback',
		]);
	});
});
