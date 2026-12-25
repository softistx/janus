/**
 * A former link whose deletion failed during `unverifiedHolder: 'replace'`:
 * it predates the user's `socialLinksSince`, and no path trusts it.
 */

import { describe, expect, it } from 'bun:test';
import { bearer } from '../../../test/auth';
import { rejection } from '../../../test/rejection';
import {
	adaGoogle,
	callbackOf,
	signInThrough,
	social,
	verifiedMember,
} from '../../../test/social';
import { StoreFailure } from '../../errors/janus-error';
import {
	interrupt,
	linkTheirs,
	squatted,
	tapped,
	theirs,
} from './complete.unverified-holder.fixtures';

const down = () => new StoreFailure('links down', { cause: null });

/**
 * The squatter's link outlives the replacement: its deletion failed once.
 * `ada` signs in again through google and holds the session in `owner`.
 */
async function leftBehind() {
	const { store, parts } = tapped();
	const harness = await squatted(
		social({ unverifiedHolder: 'replace', stepUp: true, store }),
	);
	await linkTheirs(store, harness.user.id);
	harness.clock.advance(1000);
	const links = parts.socialLinks;
	if (links === undefined) throw new Error('expected a link store');
	const { deleteSocialLink } = links;
	links.deleteSocialLink = async () => {
		throw down();
	};
	await rejection(signInThrough(harness, adaGoogle));
	links.deleteSocialLink = deleteSocialLink;
	const signedIn = await signInThrough(harness, adaGoogle);
	if (signedIn.status !== 'signedIn') throw new Error('expected a session');
	const owner = await harness.auth.authenticate(bearer(signedIn.token));
	if (owner === null) throw new Error('expected a session');
	harness.received.length = 0;
	return { ...harness, parts, links, owner };
}

type Harness = Awaited<ReturnType<typeof leftBehind>>;

const held = async (harness: Harness) =>
	(await harness.auth.social.list(harness.user)).map((link) => link.accountId);

const stored = async (harness: Harness) =>
	harness.parts.users.findUser(harness.user.id as never);

async function linkThrough(harness: Harness, stepUp: boolean) {
	const start = await harness.auth.social.link(harness.owner, {
		provider: 'github',
		...(stepUp ? { stepUp: { maxAge: 300 } } : {}),
	});
	harness.github.answer('c2', { ...theirs, authTime: harness.clock.now() });
	return harness.auth.social.complete({
		callback: callbackOf(start, 'c2'),
		flow: start.flow,
		current: harness.owner,
	});
}

describe('a former link whose deletion failed', () => {
	it('is refused at the next sign-in, and deleted', async () => {
		const harness = await leftBehind();
		expect(await held(harness)).toContain('gh-eve');

		const error = await rejection(signInThrough(harness, theirs, 'github'));

		expect(error).toMatchObject({ code: 'FLOW_MISMATCH' });
		expect(await held(harness)).toEqual(['google-ada']);
		expect(harness.received.map((e) => e.type)).toEqual([
			'user.socialUnlinked',
		]);
	});

	it('is refused at a sign-in asking a step-up', async () => {
		const harness = await leftBehind();
		const start = await harness.auth.social.start({
			provider: 'github',
			stepUp: { maxAge: 300 },
		});
		harness.github.answer('c2', { ...theirs, authTime: harness.clock.now() });

		const error = await rejection(
			harness.auth.social.complete({
				callback: callbackOf(start, 'c2'),
				flow: start.flow,
			}),
		);

		expect(error).toMatchObject({ code: 'FLOW_MISMATCH' });
		expect(await held(harness)).toEqual(['google-ada']);
	});

	it.each([
		['a link flow', false],
		['a step-up through a link flow', true],
	])('is refused at %s', async (_, stepUp) => {
		const harness = await leftBehind();

		const error = await rejection(linkThrough(harness, stepUp));

		expect(error).toMatchObject({ code: 'FLOW_MISMATCH' });
		expect(await held(harness)).toEqual(['google-ada']);
	});

	it('is still refused when its deletion fails again', async () => {
		const harness = await leftBehind();
		harness.links.deleteSocialLink = async () => {
			throw down();
		};

		for (const attempt of [
			() => signInThrough(harness, theirs, 'github'),
			() => linkThrough(harness, false),
		]) {
			expect(await rejection(attempt())).toMatchObject({
				code: 'FLOW_MISMATCH',
			});
		}
		expect(await held(harness)).toContain('gh-eve');
		expect(harness.received).toEqual([]);
	});

	it('is refused when the proof lands while its sign-in runs, and the session goes', async () => {
		const { store, parts } = tapped();
		const harness = await squatted(social({ store }));
		await linkTheirs(store, harness.user.id);
		harness.clock.advance(1000);
		const hook = interrupt(
			parts.sessions,
			'insertSession',
			'after',
			async () => {
				const record = await parts.users.findUser(harness.user.id as never);
				if (record === null) throw new Error('no such user');
				await parts.users.updateUser(
					record.id,
					{
						updatedAt: harness.clock.now(),
						socialLinksSince: harness.clock.now(),
					},
					record.version,
				);
			},
		);
		let taken = 0;
		const { revokeSession } = parts.sessions;
		parts.sessions.revokeSession = async (...args) => {
			taken += 1;
			return revokeSession(...args);
		};

		const error = await rejection(signInThrough(harness, theirs, 'github'));

		expect(hook.ran).toBe(true);
		expect(error).toMatchObject({ code: 'FLOW_MISMATCH' });
		expect(taken).toBe(1);
		expect(await harness.auth.social.list(harness.user)).toEqual([]);
	});

	it('is not a way to sign in that unlink counts', async () => {
		const harness = await leftBehind();
		const record = await stored(harness);
		if (record === null) throw new Error('no such user');
		expect(record.password).toBeNull();

		expect(
			await rejection(
				harness.auth.social.unlink(harness.user, {
					provider: 'google',
					accountId: 'google-ada',
				}),
			),
		).toMatchObject({ code: 'LAST_SIGN_IN_METHOD' });
		expect(
			await harness.auth.social.unlink(harness.user, {
				provider: 'github',
				accountId: 'gh-eve',
			}),
		).toBe(true);
	});
});

describe('socialLinksSince', () => {
	it("accepts the new holder's own link, written in the same millisecond", async () => {
		const harness = await leftBehind();
		const record = await stored(harness);
		const own = await harness.links.findSocialLink('google', 'google-ada');

		expect(record?.socialLinksSince).toEqual(own?.createdAt as Date);
		expect((await signInThrough(harness, adaGoogle)).status).toBe('signedIn');
	});

	it("keeps the new holder's own link when the clock steps back before it is written", async () => {
		const { store, parts } = tapped();
		const harness = await squatted(
			social({ unverifiedHolder: 'replace', store }),
		);
		const hook = interrupt(parts.users, 'updateUser', 'after', () =>
			harness.clock.advance(-1000),
		);

		const replaced = await signInThrough(harness, adaGoogle);

		expect(hook.ran).toBe(true);
		expect(replaced.status).toBe('signedIn');
		const record = await parts.users.findUser(harness.user.id as never);
		const own = await parts.socialLinks?.findSocialLink('google', 'google-ada');
		expect(own?.createdAt).toEqual(record?.socialLinksSince as Date);
		expect((await signInThrough(harness, adaGoogle)).status).toBe('signedIn');
	});

	it('keeps a link added by an instance whose clock runs behind', async () => {
		const harness = await leftBehind();
		harness.clock.advance(-2000);
		// A second provider vouches for the same e-mail: linked at sign-in.
		const own = {
			...theirs,
			accountId: 'gh-ada',
			email: adaGoogle.email,
			emailVerified: true,
		};

		await signInThrough(harness, own, 'github');

		expect(await held(harness)).toContain('gh-ada');
		expect((await signInThrough(harness, own, 'github')).status).toBe(
			'signedIn',
		);
	});

	it('is never part of the public user', async () => {
		const harness = await leftBehind();

		expect(harness.owner.user).not.toHaveProperty('socialLinksSince');
	});

	it('is not written when the replacement loses its versioned write', async () => {
		const { store, parts } = tapped();
		const harness = await squatted(
			social({ unverifiedHolder: 'replace', store }),
		);
		const { updateUser } = parts.users;
		interrupt(parts.users, 'updateUser', 'before', async () => {
			const record = await parts.users.findUser(harness.user.id as never);
			if (record === null) throw new Error('no such user');
			await updateUser(
				record.id,
				{ updatedAt: harness.clock.now() },
				record.version,
			);
		});

		expect(await rejection(signInThrough(harness, adaGoogle))).toMatchObject({
			code: 'VERSION_CONFLICT',
		});
		const record = await parts.users.findUser(harness.user.id as never);
		expect(record).not.toHaveProperty('socialLinksSince');
	});

	it('is not written by an ordinary first proof, and links stay as before', async () => {
		const harness = social();
		const user = await verifiedMember(harness.auth);
		await linkTheirs(harness.store, user.id);
		harness.clock.advance(1000);

		const record = await harness.store.users.findUser(user.id as never);
		expect(record?.emailVerifiedAt).not.toBeNull();
		expect(record).not.toHaveProperty('socialLinksSince');
		expect((await signInThrough(harness, theirs, 'github')).status).toBe(
			'signedIn',
		);
	});
});
