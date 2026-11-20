import { describe, expect, it } from 'bun:test';
import { isMetadataClientId } from './index';
import {
	clientId,
	document,
	fetcher,
	json,
	now,
	reason,
} from './metadata.fixtures';

describe('isMetadataClientId', () => {
	it.each([
		clientId,
		'https://client.example/x',
		'https://client.example:8443/a/b',
	])('accepts %s', (id) => {
		expect(isMetadataClientId(id)).toBe(true);
	});
	it.each([
		'client-1',
		'http://client.example/x',
		'https://client.example',
		'https://client.example/',
		'https://client.example/a#f',
		'https://localhost./a',
		'https://foo.localhost./a',
		'https://u:p@client.example/a',
		'https://client.example/a/../b',
		'https://client.example/a/./b',
		'HTTPS://Client.Example/a',
		'https://client.example:443/a',
		'https://client.example:0443/a',
		'https://client.example:/a',
	])('refuses %s', (id) => {
		expect(isMetadataClientId(id)).toBe(false);
	});
});

describe('the metadata document fetcher', () => {
	describe('the client_id', () => {
		it('must be the URL of the document', async () => {
			const { fetch } = fetcher(() =>
				json(document({ client_id: 'https://other.example/c.json' })),
			);
			expect(await reason(fetch(clientId, now))).toBe('client_id_mismatch');
		});
		it('must be present', async () => {
			const { fetch } = fetcher(() => json(document({ client_id: undefined })));
			expect(await reason(fetch(clientId, now))).toBe('client_id_mismatch');
		});
		it('must be a canonical https URL with a path, refused before any request', async () => {
			const { fetch, calls } = fetcher(() => json(document()));
			for (const bad of [
				'client-1',
				'http://client.example/x',
				'https://client.example/',
				'https://client.example/a/../b',
			]) {
				expect(await reason(fetch(bad, now))).toBe('invalid_client_id');
			}
			expect(calls).toHaveLength(0);
		});
	});
});
