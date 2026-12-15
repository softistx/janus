import { describe, expect, it } from 'bun:test';
import {
	allCases,
	describeJanusStores,
	runCase,
	SKIP_REASONS,
} from './describe';
import { referenceHarness } from './reference';
import type { ConformanceHarness } from './types';

/** The reference store, its faults included, without the optional findUsers. */
function withoutFindUsers(): ConformanceHarness {
	const reference = referenceHarness();
	return {
		async open() {
			const opened = await reference.open();
			const { findUsers: _, ...users } = opened.stores.users;
			return { ...opened, stores: { ...opened.stores, users } };
		},
	};
}

// A store that lacks an optional method still passes the whole suite: the
// cases that need it are skipped, with the reason, and every other runs.
describeJanusStores({
	name: 'the reference store without findUsers',
	harness: withoutFindUsers(),
	runner: { describe, it },
});

describe('an optional method a store lacks', () => {
	it('skips every case that needs findUsers, with the reason, faults or not', async () => {
		const needing = allCases.filter((c) =>
			[c.needs].flat().includes('findUsers'),
		);

		expect(needing.map((c) => c.id)).toEqual([
			'users.findUsers',
			'users.findUsersNone',
			'outage.findUsers',
		]);
		for (const conformanceCase of needing) {
			expect(await runCase(conformanceCase, withoutFindUsers())).toEqual({
				skipped: SKIP_REASONS.findUsers,
			});
		}
	});

	it('names faults first when a case needs both and the harness has neither', async () => {
		const outage = allCases.find((c) => c.id === 'outage.findUsers');
		if (outage === undefined) throw new Error('no outage case');
		const bare: ConformanceHarness = {
			open: async () => {
				const opened = await withoutFindUsers().open();
				return { stores: opened.stores };
			},
		};

		expect(await runCase(outage, bare)).toEqual({
			skipped: SKIP_REASONS.faults,
		});
	});
});

/** The reference store, its faults included, without the optional deleteExpiredTokens. */
function withoutDeleteExpiredTokens(): ConformanceHarness {
	const reference = referenceHarness();
	return {
		async open() {
			const opened = await reference.open();
			const { deleteExpiredTokens: _, ...tokens } = opened.stores.tokens;
			return { ...opened, stores: { ...opened.stores, tokens } };
		},
	};
}

describeJanusStores({
	name: 'the reference store without deleteExpiredTokens',
	harness: withoutDeleteExpiredTokens(),
	runner: { describe, it },
});

describe('an optional tokens method a store lacks', () => {
	it('skips both cases that need deleteExpiredTokens, with the reason, faults or not', async () => {
		const needing = allCases.filter((c) =>
			[c.needs].flat().includes('deleteExpiredTokens'),
		);

		expect(needing.map((c) => c.id)).toEqual([
			'tokens.deleteExpired',
			'outage.deleteExpiredTokens',
		]);
		for (const conformanceCase of needing) {
			expect(
				await runCase(conformanceCase, withoutDeleteExpiredTokens()),
			).toEqual({ skipped: SKIP_REASONS.deleteExpiredTokens });
		}
	});
});

/** The reference store without the optional socialLinks slot, faults included. */
function withoutSocialLinks(): ConformanceHarness {
	const reference = referenceHarness();
	return {
		async open() {
			const opened = await reference.open();
			const { socialLinks: _, ...stores } = opened.stores;
			return { ...opened, stores };
		},
	};
}

describeJanusStores({
	name: 'the reference store without the socialLinks slot',
	harness: withoutSocialLinks(),
	runner: { describe, it },
});

describe('an optional slot a store lacks', () => {
	it('skips every case that needs socialLinks, with the reason', async () => {
		const needing = allCases.filter((c) =>
			[c.needs].flat().includes('socialLinks'),
		);

		expect(needing.map((c) => c.id)).toEqual([
			'socialLinks.findVerbatim',
			'socialLinks.countByProvider',
			'socialLinks.bytesRoundTrip',
			'socialLinks.listIsolation',
			'socialLinks.insertIdempotent',
			'socialLinks.insertTaken',
			'socialLinks.insertConcurrent',
			'socialLinks.deleteOwner',
			'socialLinks.deleteUser',
			'outage.insertSocialLink',
			'outage.findSocialLink',
			'outage.listUserSocialLinks',
			'outage.deleteSocialLink',
			'outage.deleteUserSocialLinks',
		]);
		for (const conformanceCase of needing) {
			expect(await runCase(conformanceCase, withoutSocialLinks())).toEqual({
				skipped: SKIP_REASONS.socialLinks,
			});
		}
	});
});

/** The reference store without the optional passkeys slot, faults included. */
function withoutPasskeys(): ConformanceHarness {
	const reference = referenceHarness();
	return {
		async open() {
			const opened = await reference.open();
			const { passkeys: _, ...stores } = opened.stores;
			return { ...opened, stores };
		},
	};
}

describeJanusStores({
	name: 'the reference store without the passkeys slot',
	harness: withoutPasskeys(),
	runner: { describe, it },
});

describe('the optional passkeys slot a store lacks', () => {
	it('skips every case that needs passkeys, with the reason', async () => {
		const needing = allCases.filter((c) =>
			[c.needs].flat().includes('passkeys'),
		);

		expect(needing.map((c) => c.id)).toEqual([
			'passkeys.findRpIdVerbatim',
			'passkeys.findVerbatim',
			'passkeys.bytesRoundTrip',
			'passkeys.listIsolation',
			'passkeys.insertIdempotent',
			'passkeys.insertTaken',
			'passkeys.insertConcurrent',
			'passkeys.useConditional',
			'passkeys.useOwnerAndUnknown',
			'passkeys.useConcurrent',
			'passkeys.renameOwner',
			'passkeys.deleteOwner',
			'passkeys.deleteUser',
			'outage.insertPasskey',
			'outage.findPasskey',
			'outage.listUserPasskeys',
			'outage.recordPasskeyUse',
			'outage.renamePasskey',
			'outage.deletePasskey',
			'outage.deleteUserPasskeys',
		]);
		for (const conformanceCase of needing) {
			expect(await runCase(conformanceCase, withoutPasskeys())).toEqual({
				skipped: SKIP_REASONS.passkeys,
			});
		}
	});
});

/** The reference store with a users store that does not say it keeps phoneVerifiedAt. */
function withoutPhoneProof(): ConformanceHarness {
	const reference = referenceHarness();
	return {
		async open() {
			const opened = await reference.open();
			const { phoneProof: _, ...users } = opened.stores.users;
			return { ...opened, stores: { ...opened.stores, users } };
		},
	};
}

describe('a users store that does not keep the proof of a phone', () => {
	it('skips the cases that need phoneProof, with the reason', async () => {
		const needing = allCases.filter((c) =>
			[c.needs].flat().includes('phoneProof'),
		);

		expect(needing.map((c) => c.id)).toEqual([
			'users.phoneVerifiedAtSlot',
			'users.phoneVerifiedAtAbsent',
		]);
		for (const conformanceCase of needing) {
			expect(await runCase(conformanceCase, withoutPhoneProof())).toEqual({
				skipped: SKIP_REASONS.phoneProof,
			});
		}
	});
});
