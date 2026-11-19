import { describe, expect, it } from 'bun:test';
import {
	ada,
	hasher,
	password,
	person,
	signUpProved,
} from '../../../test/auth';
import { key, setup } from '../../../test/second-factor';
import { janus } from '../janus';
import { createMemoryStores } from '../port/memory';

const OLD = { id: 'old', key: key(1) } as const;
const NEW = { id: 'new', key: key(2) } as const;

/** `count` users enrolled (all active) under the `old` key, then an instance with `new` first. */
async function rotated(
	count: number,
	racing?: (store: ReturnType<typeof createMemoryStores>) => void,
) {
	const store = createMemoryStores();
	const before = setup({ store, keys: [OLD] });
	const users: { user: { id: string }; secret: string }[] = [];
	for (let i = 0; i < count; i++) {
		const { user } = await signUpProved(before.auth, {
			...ada,
			email: `u${i}@example.test`,
			password,
		});
		const { secret } = await before.auth.secondFactor.enroll(user);
		// One stays waiting for a first code, as a pending enrolment does.
		if (i > 0) {
			await before.auth.secondFactor.activate(user, before.codeOf(secret));
			before.clock.advance(30_000);
		}
		users.push({ user, secret });
	}
	racing?.(store);
	const after = setup({ store, keys: [NEW, OLD] });
	after.clock.set(before.clock.now());
	const secretsOf = async () =>
		Promise.all(
			users.map(
				async ({ user }) =>
					(await store.users.findUser(user.id))?.secondFactor?.secret ?? '',
			),
		);
	return { store, after, users, secretsOf };
}

describe('secondFactor.reseal', () => {
	it('seals every secret under the first key, a batch at a time, and resumes from its cursor', async () => {
		const { after, secretsOf, users } = await rotated(5);
		expect((await secretsOf()).every((s) => s.startsWith('v1.old.'))).toBe(
			true,
		);

		const first = await after.auth.secondFactor.reseal({ batch: 2 });
		expect(first).toMatchObject({ scanned: 2, resealed: 2, current: 0 });
		expect(first.nextCursor).not.toBeNull();
		const states = await secretsOf();
		expect(states.filter((s) => s.startsWith('v1.new.'))).toHaveLength(2);

		let progress = first;
		let resealed = first.resealed;
		while (progress.nextCursor !== null) {
			progress = await after.auth.secondFactor.reseal({
				batch: 2,
				after: progress.nextCursor,
			});
			resealed += progress.resealed;
		}
		expect(resealed).toBe(5);
		expect((await secretsOf()).every((s) => s.startsWith('v1.new.'))).toBe(
			true,
		);
		expect(users).toHaveLength(5);
	});

	it('is idempotent: a second run reseals nothing', async () => {
		const { after, secretsOf } = await rotated(3);
		await after.auth.secondFactor.reseal({ batch: 10 });
		const sealed = await secretsOf();
		const again = await after.auth.secondFactor.reseal({ batch: 10 });
		expect(again).toMatchObject({
			scanned: 3,
			resealed: 0,
			current: 3,
			nextCursor: null,
		});
		expect(await secretsOf()).toEqual(sealed);
	});

	it('keeps the secret working: the sealed code still opens after a reseal', async () => {
		const { after, users } = await rotated(2);
		await after.auth.secondFactor.reseal({ batch: 10 });
		const { user, secret } = users[1] as (typeof users)[number];
		const result = await after.auth.signIn({
			email: `u1@example.test`,
			password,
		});
		expect(result.status).toBe('secondFactor');
		if (result.status !== 'secondFactor') return;
		const signedIn = await after.auth.secondFactor.confirm(
			result.challenge,
			after.codeOf(secret),
		);
		expect(signedIn.user.id).toBe(user.id);
	});

	it('is safe against a concurrent writer and a concurrent run', async () => {
		const { after, secretsOf } = await rotated(6);
		const runs = await Promise.all([
			after.auth.secondFactor.reseal({ batch: 10 }),
			after.auth.secondFactor.reseal({ batch: 10 }),
		]);
		expect(runs.reduce((n, run) => n + run.resealed + run.skipped, 0)).toBe(
			runs.reduce((n, run) => n + run.scanned - run.current, 0),
		);
		// What a racing run skipped, a rerun settles.
		await after.auth.secondFactor.reseal({ batch: 10 });
		expect((await secretsOf()).every((s) => s.startsWith('v1.new.'))).toBe(
			true,
		);
	});

	it('counts a secret no key opens instead of stopping, and leaves users without a factor alone', async () => {
		const { after, store, users } = await rotated(2);
		await signUpProved(after.auth, {
			...ada,
			email: 'plain@example.test',
			password,
		});
		const first = users[0]?.user.id as string;
		const record = await store.users.findUser(first);
		if (record?.secondFactor == null) throw new Error('expected a factor');
		await store.users.updateUser(
			first,
			{
				updatedAt: new Date(),
				secondFactor: {
					...record.secondFactor,
					secret: 'v1.gone.aa.bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
				},
			},
			record.version,
		);
		const run = await after.auth.secondFactor.reseal({ batch: 10 });
		expect(run).toMatchObject({ resealed: 1, unreadable: 1, nextCursor: null });
	});

	it('refuses a batch that is not a positive integer', async () => {
		const { after } = await rotated(1);
		await expect(
			after.auth.secondFactor.reseal({ batch: 0 }),
		).rejects.toBeInstanceOf(TypeError);
	});

	it('counts a user who changed between the read and the write as skipped, and a rerun settles it', async () => {
		const { after, users } = await rotated(2, (store) => {
			const real = store.users.updateUser.bind(store.users);
			let raced = false;
			store.users.updateUser = async (id, patch, ifVersion) => {
				if (!raced) {
					raced = true;
					// Another writer gets there first, so this write finds a newer version.
					await real(id, { updatedAt: new Date() }, ifVersion);
				}
				return real(id, patch, ifVersion);
			};
		});
		const run = await after.auth.secondFactor.reseal({ batch: 10 });
		expect(run).toMatchObject({ resealed: 1, skipped: 1 });
		const settled = await after.auth.secondFactor.reseal({ batch: 10 });
		expect(settled).toMatchObject({ resealed: 1, skipped: 0, current: 1 });
		expect(users).toHaveLength(2);
	});

	it('refuses an after it did not mint, clamps a large batch, and refuses without keys', async () => {
		const { after, store } = await rotated(2);
		await expect(
			after.auth.secondFactor.reseal({ after: 'not-an-id' }),
		).rejects.toMatchObject({ code: 'INVALID_CURSOR' });
		expect(
			(await after.auth.secondFactor.reseal({ batch: 100000 })).scanned,
		).toBe(2);
		const bare = janus({
			user: person,
			password: { login: 'email' },
			store,
			hasher,
		});
		await expect(
			(
				bare as unknown as { secondFactor: { reseal(): Promise<unknown> } }
			).secondFactor.reseal(),
		).rejects.toBeInstanceOf(TypeError);
	});
});
