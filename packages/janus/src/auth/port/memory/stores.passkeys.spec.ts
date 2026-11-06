import { describe, expect, it } from 'bun:test';
import { mintId } from '../../../ids/id';
import { createMemoryStores } from './stores';
import { at } from './stores.fixtures';

// These specs pin the reference store's own behaviour. The conformance suite,
// in `src/conformance/`, asks the same questions of every adapter.

const passkey = (overrides: Record<string, unknown> = {}) => ({
	credentialId: 'cred-1',
	userId: mintId(),
	publicKey: 'pQECAyYgASFY',
	counter: 0,
	transports: ['internal'],
	aaguid: '00000000-0000-0000-0000-000000000000',
	backupEligible: true,
	backedUp: false,
	name: 'Laptop',
	createdAt: at(1),
	lastUsedAt: null as Date | null,
	...overrides,
});

const passkeys = () => {
	const { passkeys: store } = createMemoryStores();
	if (store === undefined) throw new Error('no passkeys slot');
	return store;
};

describe('passkeys', () => {
	it('is part of createMemoryStores', () => {
		expect(createMemoryStores().passkeys).toBeDefined();
	});

	it('keeps the first passkey of a credential and answers it to a second user', async () => {
		const store = passkeys();
		const first = passkey();
		const second = passkey({ userId: mintId() });

		expect(await store.insertPasskey(first)).toEqual(first);
		expect(await store.insertPasskey(second)).toEqual(first);
		expect(await store.findPasskey('cred-1')).toEqual(first);
	});

	it('lets one of two uses that read the same counter pass', async () => {
		const store = passkeys();
		const record = passkey({ counter: 5 });
		await store.insertPasskey(record);
		const use = { counter: 6, backedUp: false, lastUsedAt: at(2) };

		const [a, b] = await Promise.all([
			store.recordPasskeyUse(record.userId, 'cred-1', use, 5),
			store.recordPasskeyUse(record.userId, 'cred-1', use, 5),
		]);

		expect([a, b].filter((answer) => answer !== null)).toHaveLength(1);
		expect((await store.findPasskey('cred-1'))?.counter).toBe(6);
	});

	it('copies in and out, so a mutation cannot reach the store', async () => {
		const store = passkeys();
		const record = passkey();
		const answered = await store.insertPasskey(record);
		(answered.transports as string[]).push('usb');
		(record.transports as string[]).push('nfc');

		expect((await store.findPasskey('cred-1'))?.transports).toEqual([
			'internal',
		]);
	});
});
