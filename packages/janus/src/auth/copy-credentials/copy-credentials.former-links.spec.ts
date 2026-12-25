/** `copyCredentials` and the user's `socialLinksSince`. */

import { describe, expect, it } from 'bun:test';
import { newAda, oldAda, world } from './copy-credentials.fixtures';
import {
	everything,
	googleSignIn,
	run,
	stored,
} from './copy-credentials.helpers.fixtures';

type World = ReturnType<typeof world>;

/** A first proof made by a replacing provider, a second after `oldAda`'s link. */
async function replaced(instance: World['old'], id: string) {
	const record = await stored(instance, id);
	if (record === null) throw new Error('no such user');
	const now = new Date(instance.clock.now().getTime() + 1000);
	await instance.store.users.updateUser(
		record.id,
		{ updatedAt: now, socialLinksSince: now },
		record.version,
	);
	return now;
}

describe('copyCredentials and former links', () => {
	it('does not copy a link older than the source user’s socialLinksSince', async () => {
		const w = world();
		const from = await oldAda(w.old);
		const to = await newAda(w.neo);
		await replaced(w.old, from.user.id);

		const copied = await run(
			{ auth: w.old, user: from.user },
			{ auth: w.neo, user: to.user },
			{ ...everything, password: false },
		);

		expect(copied).toMatchObject({ socialLinks: { copied: 0, skipped: 1 } });
		expect(
			await w.neo.store.socialLinks?.listUserSocialLinks(to.user.id as never),
		).toEqual([]);
	});

	it('writes a copied link the target user accepts', async () => {
		const w = world();
		const from = await oldAda(w.old);
		const to = await newAda(w.neo);
		const since = await replaced(w.neo, to.user.id);

		await run(
			{ auth: w.old, user: from.user },
			{ auth: w.neo, user: to.user },
			{ ...everything, password: false },
		);

		const link = await w.neo.store.socialLinks?.findSocialLink(
			'google',
			'google-ada',
		);
		expect(link?.createdAt).toEqual(since);
		w.clock.advance(1000);
		expect((await googleSignIn(w.neo)).status).not.toBe('linked');
		expect(
			await w.neo.store.socialLinks?.findSocialLink('google', 'google-ada'),
		).not.toBeNull();
	});
});
