import { describe, expect, it } from 'bun:test';
import { mintId } from '../../../ids/id';
import { createMemoryStores } from './stores';
import { at } from './stores.fixtures';

// These specs pin the reference store's own behaviour. The conformance suite,
// in `src/conformance/`, asks the same questions of every adapter.

const link = (overrides: Record<string, unknown> = {}) => ({
	provider: 'google',
	accountId: 'acct-1',
	userId: mintId(),
	email: 'ada@example.test' as string | null,
	createdAt: at(1),
	...overrides,
});

const socialLinks = () => {
	const { socialLinks: store } = createMemoryStores();
	if (store === undefined) throw new Error('no socialLinks slot');
	return store;
};

describe('socialLinks', () => {
	it('is part of createMemoryStores', () => {
		expect(createMemoryStores().socialLinks).toBeDefined();
	});

	it('keeps the first link of a pair and answers it to a second user', async () => {
		const store = socialLinks();
		const first = link();
		const second = link({ userId: mintId() });

		expect(await store.insertSocialLink(first)).toEqual(first);
		expect(await store.insertSocialLink(second)).toEqual(first);
		expect(await store.findSocialLink('google', 'acct-1')).toEqual(first);
	});

	it('lets twenty concurrent inserts of one pair leave one record, all answering it', async () => {
		const store = socialLinks();

		const answers = await Promise.all(
			Array.from({ length: 20 }, () => store.insertSocialLink(link())),
		);

		const owners = new Set(answers.map((a) => a.userId));
		expect(owners.size).toBe(1);
	});

	it('copies records in and out', async () => {
		const store = socialLinks();
		const record = link();
		await store.insertSocialLink(record);

		const answered = await store.findSocialLink('google', 'acct-1');
		(answered as { email: string | null }).email = 'changed';

		expect((await store.findSocialLink('google', 'acct-1'))?.email).toBe(
			'ada@example.test',
		);
	});

	it('deletes a link only for its owner', async () => {
		const store = socialLinks();
		const record = link();
		await store.insertSocialLink(record);

		expect(await store.deleteSocialLink(mintId(), 'google', 'acct-1')).toBe(
			false,
		);
		expect(await store.findSocialLink('google', 'acct-1')).toEqual(record);
		expect(
			await store.deleteSocialLink(record.userId, 'google', 'acct-1'),
		).toBe(true);
		expect(
			await store.deleteSocialLink(record.userId, 'google', 'acct-1'),
		).toBe(false);
	});
});
