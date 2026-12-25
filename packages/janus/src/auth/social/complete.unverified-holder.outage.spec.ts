import { describe, expect, it } from 'bun:test';
import { bearer } from '../../../test/auth';
import { rejection } from '../../../test/rejection';
import { adaGoogle, signInThrough, social } from '../../../test/social';
import { StoreFailure } from '../../errors/janus-error';
import {
	linkTheirs,
	squatted,
	tapped,
} from './complete.unverified-holder.fixtures';

async function replacing() {
	const { store, parts } = tapped();
	const harness = await squatted(
		social({ unverifiedHolder: 'replace', store }),
	);
	await linkTheirs(store, harness.user.id);
	const links = parts.socialLinks;
	if (links === undefined) throw new Error('expected a link store');
	return { ...harness, parts, links };
}

const down = (what: string) => new StoreFailure(what, { cause: null });

describe("social.complete with unverifiedHolder: 'replace', and a store failing during the cleanup", () => {
	it('tries every link when one fails to go, sweeps the sessions, and throws', async () => {
		const harness = await replacing();
		await harness.links.insertSocialLink({
			userId: harness.user.id,
			provider: 'github',
			accountId: 'gh-second',
			email: null,
			createdAt: harness.clock.now(),
		});
		const { deleteSocialLink } = harness.links;
		harness.links.deleteSocialLink = async (userId, provider, accountId) => {
			if (accountId === 'gh-eve') throw down('links down');
			return deleteSocialLink(userId, provider, accountId);
		};
		let sweeps = 0;
		const { revokeUserSessions } = harness.parts.sessions;
		harness.parts.sessions.revokeUserSessions = async (...args) => {
			sweeps += 1;
			return revokeUserSessions(...args);
		};

		expect(await rejection(signInThrough(harness, adaGoogle))).toMatchObject({
			code: 'STORE_FAILED',
		});

		expect(await harness.auth.social.list(harness.user)).toMatchObject([
			{ accountId: 'gh-eve' },
		]);
		expect(sweeps).toBe(2);
		expect(await harness.auth.authenticate(bearer(harness.token))).toBeNull();
		expect(
			harness.received.filter((e) => e.type === 'user.socialUnlinked'),
		).toHaveLength(1);
	});

	it('throws when the second sweep fails, with the links already dropped', async () => {
		const harness = await replacing();
		let sweeps = 0;
		const { revokeUserSessions } = harness.parts.sessions;
		harness.parts.sessions.revokeUserSessions = async (...args) => {
			sweeps += 1;
			if (sweeps === 2) throw down('sessions down');
			return revokeUserSessions(...args);
		};

		expect(await rejection(signInThrough(harness, adaGoogle))).toMatchObject({
			code: 'STORE_FAILED',
		});
		expect(sweeps).toBe(2);
		expect(await harness.auth.social.list(harness.user)).toEqual([]);
	});

	it('still sweeps the sessions when the links cannot be listed', async () => {
		const harness = await replacing();
		let sweeps = 0;
		const { revokeUserSessions } = harness.parts.sessions;
		harness.parts.sessions.revokeUserSessions = async (...args) => {
			sweeps += 1;
			return revokeUserSessions(...args);
		};
		harness.links.listUserSocialLinks = async () => {
			throw down('links down');
		};

		expect(await rejection(signInThrough(harness, adaGoogle))).toMatchObject({
			code: 'STORE_FAILED',
		});
		expect(sweeps).toBe(2);
	});
});
