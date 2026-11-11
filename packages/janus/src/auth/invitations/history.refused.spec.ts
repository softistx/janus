import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import { accepted, lapsed, revoked, WHEN } from './history.fixtures';
import { DAY, setup } from './invitations.fixtures';
import { setupTypes } from './invitations.types.fixtures';

const page = { status: null, first: 50, after: null } as const;

describe('invitations.importHistory: a record that is refused', () => {
	const invalid: [string, Record<string, unknown>, string][] = [
		['key', { key: '' }, 'key'],
		['key', { key: 'k'.repeat(101) }, 'key'],
		['key', { key: 7 }, 'key'],
		['key', { key: undefined }, 'key'],
		['scope', { scope: '' }, 'scope'],
		['email', { email: 'nobody' }, 'email'],
		['name', { name: '  ' }, 'name'],
		['role', { role: undefined }, 'role'],
		['locale', { locale: '' }, 'locale'],
		['ref', { ref: 'r'.repeat(101) }, 'ref'],
		['invitedBy', { invitedBy: 'nobody' }, 'invitedBy'],
		['status', { status: 'expired' }, 'status'],
		['status', { status: undefined }, 'status'],
		['createdAt', { createdAt: '2026-01-01' }, 'createdAt'],
		['createdAt', { createdAt: new Date('x') }, 'createdAt'],
		['createdAt', { createdAt: new Date(-1) }, 'createdAt'],
		['createdAt', { createdAt: new Date(2 ** 48) }, 'createdAt'],
		['expiresAt', { expiresAt: 5 }, 'expiresAt'],
		['updatedAt', { updatedAt: 'x' }, 'updatedAt'],
		['acceptedAt', { acceptedAt: undefined }, 'acceptedAt'],
		['acceptedBy', { acceptedBy: 'nobody' }, 'acceptedBy'],
	];

	it.each(invalid)(
		'refuses a bad %s as invalid on that field, and writes nothing',
		async (_name, patch, field) => {
			const { auth, store } = setup();

			const report = await auth.invitations.importHistory([
				accepted('k1', patch) as never,
			]);

			expect(report).toMatchObject({ inserted: 0, refused: 1 });
			expect(report.items[0]).toMatchObject({
				outcome: 'refused',
				reason: 'invalid',
				field,
			});
			expect((await store.listScopeInvitations('org-1', page)).items).toEqual(
				[],
			);
		},
	);

	it('refuses a revoked record without revokedAt, or with a revokedBy that is no id', async () => {
		const { auth } = setup();

		const report = await auth.invitations.importHistory([
			revoked('v1', { revokedAt: undefined }) as never,
			revoked('v2', { revokedBy: 'nobody' }) as never,
		]);

		expect(report.items).toMatchObject([
			{ reason: 'invalid', field: 'revokedAt' },
			{ reason: 'invalid', field: 'revokedBy' },
		]);
	});

	it('refuses a live pending record as live-pending, and gives its id', async () => {
		const { auth, store } = setup();
		const live = lapsed('l1', {
			createdAt: new Date(WHEN.getTime() + 55 * DAY),
		});

		const report = await auth.invitations.importHistory([live as never]);

		expect(report.items[0]).toMatchObject({
			reason: 'live-pending',
			key: 'l1',
		});
		expect(typeof report.items[0]?.id).toBe('string');
		expect((await store.listScopeInvitations('org-1', page)).items).toEqual([]);
	});

	it('refuses a pending record whose scope and address hold a pending invitation, however it came', async () => {
		const { auth } = setup();
		await auth.invitations.importHistory([lapsed('c1') as never]);

		const report = await auth.invitations.importHistory([
			lapsed('c2', { email: 'c1@example.com' }) as never,
			lapsed('c3', { email: 'c3@example.com' }) as never,
			lapsed('c4', { email: 'c3@example.com' }) as never,
		]);

		expect(
			report.items.map((item) => item.outcome === 'refused' && item.reason),
		).toEqual(['pending-held', false, 'pending-held']);
	});

	it('still imports an accepted or revoked record for an address that holds a pending one', async () => {
		const { auth } = setup();
		await auth.invitations.importHistory([lapsed('m1') as never]);

		const report = await auth.invitations.importHistory([
			accepted('m2', { email: 'm1@example.com' }) as never,
			revoked('m3', { email: 'm1@example.com' }) as never,
		]);

		expect(report.inserted).toBe(2);
	});

	it('refuses the second of two records with one scope and key as duplicate-key, and imports the first', async () => {
		const { auth } = setup();

		const report = await auth.invitations.importHistory([
			accepted('dup') as never,
			revoked('dup', { email: 'other@example.com' }) as never,
		]);

		expect(report).toMatchObject({ inserted: 1, refused: 1 });
		expect(report.items[1]).toMatchObject({
			reason: 'duplicate-key',
			key: 'dup',
		});
		expect(report.items[1]?.id).toBe(report.items[0]?.id as string);
	});

	it('goes on after a refusal, in order', async () => {
		const { auth } = setup();

		const report = await auth.invitations.importHistory([
			accepted('g1') as never,
			accepted('g2', { email: 'nobody' }) as never,
			accepted('g3') as never,
		]);

		expect(report.items.map((item) => item.outcome)).toEqual([
			'inserted',
			'refused',
			'inserted',
		]);
		expect(report.items.map((item) => item.key)).toEqual(['g1', 'g2', 'g3']);
	});

	it('names a shape and never a value in what it reports', async () => {
		const { auth } = setup();

		const report = await auth.invitations.importHistory([
			accepted('secret-key', { email: 'secret-person' }) as never,
		]);

		expect(JSON.stringify(report.items[0])).not.toContain('secret-person');
	});

	describe('with several user types', () => {
		it('refuses a type that is not listed as unknown-type, an absent or numeric one as invalid, and takes a listed one', async () => {
			const { auth, store } = setupTypes();

			const report = await auth.invitations.importHistory([
				accepted('t1', { type: 'nurse' }) as never,
				accepted('t2') as never,
				accepted('t3', { type: 5 }) as never,
				accepted('t4', { type: 'guardian' }) as never,
			]);

			expect(
				report.items.map((item) => item.outcome === 'refused' && item.reason),
			).toEqual(['unknown-type', 'invalid', 'invalid', false]);
			expect(report.items[1]).toMatchObject({ field: 'type' });
			expect(
				(await store.findInvitation(report.items[3]?.id as string))?.type,
			).toBe('guardian');
		});
	});
});

describe('invitations.importHistory: the call', () => {
	it.each([
		['not an array', 'records'],
		['an object', {}],
		['null', null],
	])('throws a TypeError for records that are %s', async (_name, records) => {
		const { auth } = setup();

		const error = await rejection(
			auth.invitations.importHistory(records as never),
		);

		expect(error).toBeInstanceOf(TypeError);
		expect((error as Error).message).toBe(
			'invitations.importHistory: records must be an array',
		);
	});

	it('throws a TypeError for more than 1000 records, and writes nothing', async () => {
		const { auth, store } = setup();
		const records = Array.from({ length: 1001 }, (_, n) => accepted(`n${n}`));

		const error = await rejection(
			auth.invitations.importHistory(records as never),
		);

		expect(error).toBeInstanceOf(TypeError);
		expect((error as Error).message).toContain('at most 1000');
		expect((await store.listScopeInvitations('org-1', page)).items).toEqual([]);
	});

	it('takes exactly 1000 records and an empty array', async () => {
		const { auth } = setup();

		const full = await auth.invitations.importHistory(
			Array.from({ length: 1000 }, (_, n) => accepted(`n${n}`)) as never,
		);
		const empty = await auth.invitations.importHistory([]);

		expect(full.inserted).toBe(1000);
		expect(empty).toEqual({
			dryRun: false,
			inserted: 0,
			present: 0,
			refused: 0,
			items: [],
		});
	});

	it.each([
		['a string', 'dry'],
		['null', null],
		['an array', []],
		['a dryRun that is no boolean', { dryRun: 'yes' }],
	])('throws a TypeError for options that are %s', async (_name, options) => {
		const { auth } = setup();

		const error = await rejection(
			auth.invitations.importHistory([], options as never),
		);

		expect(error).toBeInstanceOf(TypeError);
	});
});
