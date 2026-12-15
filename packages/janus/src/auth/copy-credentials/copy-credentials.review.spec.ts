import { describe, expect, it } from 'bun:test';
import { ada, password, signUpProved } from '../../../test/auth';
import { rejection } from '../../../test/rejection';
import { key } from '../../../test/second-factor';
import type { UserEvent } from '../events';
import { phoneApp } from '../phone/phone-code.fixtures';
import { createMemoryStores } from '../port/memory';
import { instance, newAda, oldAda, world } from './copy-credentials.fixtures';
import {
	armable,
	everything,
	hooked,
	run,
	stored,
	unproveEmail,
	withoutPassword,
} from './copy-credentials.helpers.fixtures';
import { copyCredentials } from './index';

const refused = (error: unknown, reason: string) =>
	expect(error).toMatchObject({ name: 'CopyCredentialsRefusal', reason });

const none = {
	password: false,
	secondFactor: false,
	passkeys: false,
	socialLinks: false,
};
const onlyPassword = { ...none, password: true };
const onlyLinks = { ...none, socialLinks: true };

/** A source (everything), a proved target with no password, firstFactor on. */
async function merge(neo: Parameters<typeof world>[0] = {}) {
	const w = world({
		neo: { firstFactor: true, ...neo.neo },
		old: neo.old ?? {},
	});
	const from = await oldAda(w.old);
	const to = await newAda(w.neo);
	await withoutPassword(w.neo, to.user.id);
	return { ...w, from, to };
}
type Merged = Awaited<ReturnType<typeof merge>>;

const sides = (w: Merged) =>
	[
		{ auth: w.old, user: w.from.user },
		{ auth: w.neo, user: w.to.user },
	] as const;

const linksOf = (w: Merged) =>
	w.neo.store.socialLinks?.listUserSocialLinks(w.to.user.id as never);
const passkeysOf = (w: Merged) =>
	w.neo.store.passkeys?.listUserPasskeys(w.to.user.id as never);

/** A member (phone only) of a `phoneApp`, signed up by its first code. */
async function member(app: ReturnType<typeof phoneApp>, phone: string) {
	const issued = await app.auth.member.phoneCode.request(phone);
	if (issued === null) throw new Error('expected a code');
	return (
		await app.auth.member.phoneCode.confirm(issued.challenge, issued.code)
	).user;
}
async function unprovePhone(app: ReturnType<typeof phoneApp>, id: string) {
	const record = await app.store.users.findUser(id as never);
	if (record === null) throw new Error('no such user');
	await app.store.users.updateUser(
		record.id,
		{ updatedAt: app.clock.now(), phoneVerifiedAt: null },
		record.version,
	);
}

describe('C1: an unproved source cannot push its credentials', () => {
	it('refuses a squatter source (unproved e-mail) before anything is copied', async () => {
		const w = await merge();
		await unproveEmail(w.old, w.from.user.id);
		const before = await stored(w.neo, w.to.user.id);
		const [from, to] = sides(w);

		for (const take of [everything, onlyPassword, onlyLinks]) {
			refused(await rejection(run(from, to, take)), 'source-unproved');
		}

		const after = await stored(w.neo, w.to.user.id);
		expect(after?.version).toBe(before?.version);
		expect(after?.password).toBeNull();
		expect(await linksOf(w)).toEqual([]);
	});

	it('refuses a phone-only source whose number is unproved', async () => {
		const a = phoneApp();
		const b = phoneApp();
		const source = await member(a, '+237600000001');
		const target = await member(b, '+237600000001');
		const call = () =>
			copyCredentials({
				from: { auth: a.auth, user: source },
				to: { auth: b.auth, user: target },
				take: onlyLinks,
			});
		expect((await call()).socialLinks).toEqual({ copied: 0, skipped: 0 });

		await unprovePhone(a, source.id);

		refused(await rejection(call()), 'source-unproved');
	});
});

describe('H1: an unproved target is never written, whatever is taken', () => {
	it.each([
		['password', onlyPassword],
		['social links', onlyLinks],
		['second factor', { ...none, secondFactor: true }],
		['passkeys', { ...none, passkeys: true }],
		['everything', everything],
	])(
		'refuses %s with a target-unproved CopyCredentialsRefusal',
		async (_name, take) => {
			const w = await merge();
			await unproveEmail(w.neo, w.to.user.id);
			const before = await stored(w.neo, w.to.user.id);
			const [from, to] = sides(w);

			const error = await rejection(run(from, to, take));

			refused(error, 'target-unproved');
			expect(error).toBeInstanceOf(TypeError);
			expect((await stored(w.neo, w.to.user.id))?.version).toBe(
				before?.version,
			);
			expect(await linksOf(w)).toEqual([]);
			expect(await passkeysOf(w)).toEqual([]);
		},
	);

	it('refuses a phone-only target whose number is unproved', async () => {
		const a = phoneApp();
		const b = phoneApp();
		const source = await member(a, '+237600000009');
		const target = await member(b, '+237600000009');
		await unprovePhone(b, target.id);

		refused(
			await rejection(
				copyCredentials({
					from: { auth: a.auth, user: source },
					to: { auth: b.auth, user: target },
					take: onlyLinks,
				}),
			),
			'target-unproved',
		);
	});
});

describe('H2: no MFA downgrade', () => {
	it.each([
		['the password', onlyPassword],
		['the social links', onlyLinks],
		['both', { ...none, password: true, socialLinks: true }],
	])(
		'refuses %s when the source has a factor and the target would have none',
		async (_name, take) => {
			const w = await merge();
			const [from, to] = sides(w);
			const before = await stored(w.neo, w.to.user.id);

			refused(await rejection(run(from, to, take)), 'second-factor-required');

			expect((await stored(w.neo, w.to.user.id))?.version).toBe(
				before?.version,
			);
			expect(await linksOf(w)).toEqual([]);
		},
	);

	it('allows it when the target already holds the same active factor', async () => {
		const w = await merge();
		const [from, to] = sides(w);
		await run(from, to, { ...none, secondFactor: true });

		const report = await run(from, to, {
			...none,
			password: true,
			socialLinks: true,
		});

		expect(report.password).toBe('copied');
		expect(report.socialLinks.copied).toBe(1);
	});

	it('allows it when the same call copies the factor', async () => {
		const w = await merge();
		const [from, to] = sides(w);

		const report = await run(from, to, {
			...none,
			password: true,
			secondFactor: true,
		});

		expect(report).toMatchObject({
			password: 'copied',
			secondFactor: 'copied',
		});
	});

	it('is not in the way when the source has no active factor', async () => {
		const w = world({ neo: { firstFactor: true } });
		const { user } = await signUpProved(w.old.auth, { ...ada, password });
		const to = await newAda(w.neo);
		await withoutPassword(w.neo, to.user.id);

		const report = await run(
			{ auth: w.old, user },
			{ auth: w.neo, user: to.user },
			onlyPassword,
		);

		expect(report.password).toBe('copied');
	});
});

describe('M1: two different users of one instance or store are not cloned', () => {
	it('refuses two users of the same instance', async () => {
		const w = await merge();
		const eve = await newAda(w.old, 'eve@example.test');
		await withoutPassword(w.old, eve.user.id);

		const error = await rejection(
			run({ auth: w.old, user: w.from.user }, { auth: w.old, user: eve.user }),
		);

		refused(error, 'same-instance');
		expect((await stored(w.old, eve.user.id))?.password).toBeNull();
	});

	it('refuses two instances over one store', async () => {
		const w = await merge();
		const eve = await newAda(w.old, 'eve@example.test');
		await withoutPassword(w.old, eve.user.id);
		const twin = instance(w.old.clock, {
			rpId: 'twin.example.test',
			sealing: { id: 't1', key: key(3) },
			store: w.old.store,
		});

		refused(
			await rejection(
				run({ auth: w.old, user: w.from.user }, { auth: twin, user: eve.user }),
			),
			'same-instance',
		);
		expect((await stored(w.old, eve.user.id))?.password).toBeNull();
	});
});

describe('M2, L2: a credential id is counted, never a whole-copy refusal', () => {
	it('skips an id held by another target user and reports it as held', async () => {
		const w = await merge();
		const other = await newAda(w.neo, 'grace@example.test');
		const held = await w.old.store.passkeys?.findPasskey(w.from.credentialId);
		if (held == null) throw new Error('expected a passkey');
		await w.neo.store.passkeys?.insertPasskey({
			...held,
			userId: other.user.id as never,
		});
		const [from, to] = sides(w);

		const report = await run(from, to);

		expect(report.passkeys).toEqual({
			copied: 0,
			skipped: 0,
			held: 1,
			conflicts: 0,
		});
		expect(report.password).toBe('copied');
		expect(
			(await w.neo.store.passkeys?.findPasskey(w.from.credentialId))?.userId,
		).toBe(other.user.id);
	});

	it('counts an id the target holds with another public key as a conflict, not skipped', async () => {
		const w = await merge();
		const held = await w.old.store.passkeys?.findPasskey(w.from.credentialId);
		if (held == null) throw new Error('expected a passkey');
		await w.neo.store.passkeys?.insertPasskey({
			...held,
			userId: w.to.user.id as never,
			publicKey: `${held.publicKey}-forged`,
			rpId: undefined,
			userHandle: undefined,
		} as never);
		const [from, to] = sides(w);

		const report = await run(from, to);

		expect(report.passkeys).toEqual({
			copied: 0,
			skipped: 0,
			held: 0,
			conflicts: 1,
		});
		expect(
			(await w.neo.store.passkeys?.findPasskey(w.from.credentialId))?.publicKey,
		).toBe(`${held.publicKey}-forged`);
	});

	it('a squatted social subject is still a refusal, and nothing is written', async () => {
		const w = await merge();
		const squatter = await newAda(w.neo, 'mallory@example.test');
		await w.neo.store.socialLinks?.insertSocialLink({
			provider: 'google',
			accountId: 'google-ada',
			userId: squatter.user.id as never,
			email: 'mallory@example.test',
			createdAt: w.neo.clock.now(),
		});
		const [from, to] = sides(w);

		refused(await rejection(run(from, to)), 'social-link-held');
		expect((await stored(w.neo, w.to.user.id))?.password).toBeNull();
	});
});

describe('L5 and the report', () => {
	it('stamps a copied password with the target clock', async () => {
		const w = await merge();
		w.neo.clock.advance(86_400_000);
		const [from, to] = sides(w);

		await run(from, to);

		const after = await stored(w.neo, w.to.user.id);
		expect(after?.password?.updatedAt.getTime()).toBe(
			w.neo.clock.now().getTime(),
		);
	});

	it('reports recoveryCodesReset true exactly when the second factor was copied', async () => {
		const w = await merge();
		const [from, to] = sides(w);

		expect((await run(from, to)).recoveryCodesReset).toBe(true);
		expect((await run(from, to)).recoveryCodesReset).toBe(false);
	});
});

describe('M3, M4, L3: a race after the first write is a refusal, its cleanup thorough', () => {
	const secondPasskey = async (w: Merged) => {
		const held = await w.old.store.passkeys?.findPasskey(w.from.credentialId);
		if (held == null) throw new Error('expected a passkey');
		await w.old.store.passkeys?.insertPasskey({
			...held,
			credentialId: 'cred-two',
		});
	};

	/** A target store that changes the target once a passkey landed. */
	const raced = (
		change: Record<string, unknown>,
		guard: (r: {
			secondFactor: unknown;
			emailVerifiedAt: unknown;
			active: boolean;
		}) => boolean,
	) => {
		const stores = createMemoryStores();
		const box = { id: '' };
		const wrapped = hooked(stores, 'passkeys', 'insertPasskey', async () => {
			if (box.id === '') return;
			const record = await stores.users.findUser(box.id as never);
			if (record === null || !guard(record)) return;
			await stores.users.updateUser(
				record.id,
				{ updatedAt: new Date(), ...change } as never,
				record.version,
			);
		});
		return { stores: wrapped, box };
	};

	it('the second factor disabled while the passkeys land: refused, every passkey withdrawn', async () => {
		const r = raced({ secondFactor: null }, (u) => u.secondFactor !== null);
		const w = await merge({ neo: { store: r.stores, firstFactor: false } });
		await secondPasskey(w);
		r.box.id = w.to.user.id;
		const [from, to] = sides(w);

		const error = await rejection(run(from, to));

		refused(error, 'passkey-needs-second-factor');
		expect(error).toMatchObject({ afterWrite: true });
		expect(await passkeysOf(w)).toEqual([]);
	});

	it('the e-mail unproved while the passkeys land: target-unproved, passkeys withdrawn', async () => {
		const r = raced(
			{ emailVerifiedAt: null },
			(u) => u.emailVerifiedAt !== null,
		);
		const w = await merge({ neo: { store: r.stores } });
		r.box.id = w.to.user.id;
		const [from, to] = sides(w);

		const error = await rejection(run(from, to));

		refused(error, 'target-unproved');
		expect(error).toMatchObject({ afterWrite: true });
		expect(await passkeysOf(w)).toEqual([]);
	});

	it('the target disabled while the passkeys land: target-disabled', async () => {
		const r = raced({ active: false }, (u) => u.active);
		const w = await merge({ neo: { store: r.stores } });
		r.box.id = w.to.user.id;
		const [from, to] = sides(w);

		const error = await rejection(run(from, to));

		refused(error, 'target-disabled');
		expect(error).toMatchObject({ afterWrite: true });
		expect(await passkeysOf(w)).toEqual([]);
	});

	it('a withdrawal that fails does not mask the refusal, and every delete is attempted', async () => {
		const r = raced(
			{ emailVerifiedAt: null },
			(u) => u.emailVerifiedAt !== null,
		);
		let deletes = 0;
		const real = r.stores.passkeys as unknown as Record<string, unknown>;
		const passkeys = new Proxy(real, {
			get(object, k) {
				const v = Reflect.get(object, k);
				if (k !== 'deletePasskey' || typeof v !== 'function') return v;
				return (...args: unknown[]) => {
					deletes += 1;
					return deletes === 1
						? Promise.reject(new Error('delete failed'))
						: v.apply(object, args);
				};
			},
		});
		const w = await merge({
			neo: { store: { ...r.stores, passkeys } as never },
		});
		await secondPasskey(w);
		r.box.id = w.to.user.id;
		const [from, to] = sides(w);

		const error = (await rejection(run(from, to))) as Error;

		refused(error, 'target-unproved');
		expect(deletes).toBe(2);
		expect(error.cause).toBeInstanceOf(AggregateError);
		expect((error.cause as AggregateError).errors).toHaveLength(1);
		expect(await passkeysOf(w)).toHaveLength(1);
	});

	it("links: a target unproved after the links landed has only this run's links withdrawn", async () => {
		const stores = createMemoryStores();
		const box = { id: '' };
		const wrapped = hooked(
			stores,
			'socialLinks',
			'insertSocialLink',
			async () => {
				const record =
					box.id === '' ? null : await stores.users.findUser(box.id as never);
				if (record === null || record.emailVerifiedAt === null) return;
				await stores.users.updateUser(
					record.id,
					{ updatedAt: new Date(), emailVerifiedAt: null },
					record.version,
				);
			},
		);
		const w = await merge({ neo: { store: wrapped } });
		box.id = w.to.user.id;
		const [from, to] = sides(w);

		const error = await rejection(run(from, to));

		refused(error, 'target-unproved');
		expect(error).toMatchObject({ afterWrite: true });
		expect(await linksOf(w)).toEqual([]);
		expect((await passkeysOf(w))?.length).toBe(1);
	});

	it('a refusal before any write says afterWrite false', async () => {
		const w = await merge();
		await unproveEmail(w.neo, w.to.user.id);
		const [from, to] = sides(w);

		expect(await rejection(run(from, to))).toMatchObject({
			reason: 'target-unproved',
			afterWrite: false,
		});
	});
});

describe('the event and the leaks', () => {
	it('emits one user.credentialsCopied with states and counts only, and none for a no-op re-run', async () => {
		const events: UserEvent[] = [];
		const w = world({
			neo: { firstFactor: true, events: (e) => void events.push(e) },
		});
		const from = await oldAda(w.old);
		const to = await newAda(w.neo);
		await withoutPassword(w.neo, to.user.id);
		events.length = 0;

		await run({ auth: w.old, user: from.user }, { auth: w.neo, user: to.user });
		const copied = events.filter(
			(e) => (e.type as string) === 'user.credentialsCopied',
		);
		expect(copied).toHaveLength(1);
		expect(copied[0]).toMatchObject({ userId: to.user.id });
		const text = JSON.stringify(copied[0]);
		const source = await stored(w.old, from.user.id);
		for (const secret of [
			source?.password?.hash ?? '#',
			source?.secondFactor?.secret ?? '#',
			from.secret,
			from.credentialId,
			'google-ada',
			...from.recoveryCodes,
		]) {
			expect(text).not.toContain(secret);
		}

		events.length = 0;
		await run({ auth: w.old, user: from.user }, { auth: w.neo, user: to.user });
		expect(
			events.filter((e) => (e.type as string) === 'user.credentialsCopied'),
		).toEqual([]);
	});

	it('a StoreFailure whose cause carries data is rethrown as it is and never reaches the report', async () => {
		const armed = armable(
			createMemoryStores(),
			'users',
			'updateUser',
			'row hunter2-secret-hash',
		);
		const w = world({ neo: { firstFactor: true, store: armed.stores } });
		const from = await oldAda(w.old);
		const to = await newAda(w.neo);
		await withoutPassword(w.neo, to.user.id);
		armed.arm();

		const error = (await rejection(
			run({ auth: w.old, user: from.user }, { auth: w.neo, user: to.user }),
		)) as Error;

		expect(error.name).toBe('StoreFailure');
		expect(error.message).not.toContain('hunter2-secret-hash');
	});
});

describe('concurrent duplicate runs', () => {
	it('two runs at once leave exactly one copy of everything', async () => {
		const w = await merge();
		const [from, to] = sides(w);

		const settled = await Promise.allSettled([run(from, to), run(from, to)]);

		expect(settled.some((s) => s.status === 'fulfilled')).toBe(true);
		for (const s of settled) {
			if (s.status === 'rejected') {
				expect(['StoreConflict', 'CopyCredentialsRefusal']).toContain(
					s.reason?.name,
				);
			}
		}
		expect(await passkeysOf(w)).toHaveLength(1);
		expect(await linksOf(w)).toHaveLength(1);
		expect((await run(from, to)).password).toBe('unchanged');
	});
});
