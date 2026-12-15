import { describe, expect, it } from 'bun:test';
import { ada, password } from '../../../test/auth';
import { rejection } from '../../../test/rejection';
import { key } from '../../../test/second-factor';
import { seal } from '../sealing';
import { instance, newAda, oldAda, world } from './copy-credentials.fixtures';
import {
	everything,
	run,
	stored,
	withoutPassword,
} from './copy-credentials.helpers.fixtures';
import { copyCredentials } from './index';

const merge = async (neo: Parameters<typeof world>[0] = {}) => {
	const w = world({
		neo: { firstFactor: true, ...neo.neo },
		old: neo.old ?? {},
	});
	const from = await oldAda(w.old);
	const to = await newAda(w.neo);
	await withoutPassword(w.neo, to.user.id);
	return { ...w, from, to };
};

const refused = (error: unknown, reason: string) =>
	expect(error).toMatchObject({ name: 'CopyCredentialsRefusal', reason });

describe('copyCredentials: refuses, and writes nothing', () => {
	it('the same user of the same instance', async () => {
		const w = await merge();

		const error = await rejection(
			run(
				{ auth: w.old, user: w.from.user },
				{ auth: w.old, user: w.from.user },
			),
		);

		refused(error, 'same-user');
	});

	it('the same user through another instance over the same store', async () => {
		const w = await merge();
		const twin = instance(w.old.clock, {
			rpId: 'old.example.test',
			sealing: { id: 'k1', key: key(1) },
			store: w.old.store,
		});

		const error = await rejection(
			run(
				{ auth: w.old, user: w.from.user },
				{ auth: twin, user: w.from.user },
			),
		);

		refused(error, 'same-user');
	});

	it('a source or a target that does not exist', async () => {
		const w = await merge();
		const ghost = { id: '019b0000-0000-7000-8000-000000000000' };

		refused(
			await rejection(
				run({ auth: w.old, user: ghost }, { auth: w.neo, user: w.to.user }),
			),
			'source-missing',
		);
		refused(
			await rejection(
				run({ auth: w.old, user: w.from.user }, { auth: w.neo, user: ghost }),
			),
			'target-missing',
		);
		refused(
			await rejection(
				run(
					{ auth: w.old, user: w.from.user },
					{ auth: w.neo, user: { id: 'not-an-id' } },
				),
			),
			'target-missing',
		);
	});

	it('an auth that janus() did not answer', async () => {
		const w = await merge();

		const error = await rejection(
			copyCredentials({
				from: { auth: {}, user: w.from.user },
				to: { auth: w.neo.auth, user: w.to.user },
				take: everything,
			}),
		);

		refused(error, 'unknown-instance');
	});

	it('a disabled source and a disabled target', async () => {
		const w = await merge();
		const disable = async (instance: typeof w.old, id: string) => {
			const record = await stored(instance, id);
			if (record === null) throw new Error('no user');
			await instance.store.users.updateUser(
				record.id,
				{ updatedAt: instance.clock.now(), active: false },
				record.version,
			);
		};
		await disable(w.old, w.from.user.id);
		refused(
			await rejection(
				run(
					{ auth: w.old, user: w.from.user },
					{ auth: w.neo, user: w.to.user },
				),
			),
			'source-disabled',
		);
		const v = await stored(w.old, w.from.user.id);
		if (v)
			await w.old.store.users.updateUser(
				v.id,
				{ updatedAt: w.old.clock.now(), active: true },
				v.version,
			);

		await disable(w.neo, w.to.user.id);
		refused(
			await rejection(
				run(
					{ auth: w.old, user: w.from.user },
					{ auth: w.neo, user: w.to.user },
				),
			),
			'target-disabled',
		);
		expect((await stored(w.neo, w.to.user.id))?.secondFactor).toBeNull();
	});

	it('a TOTP secret sealed for another user id fails closed', async () => {
		const w = await merge();
		const record = await stored(w.old, w.from.user.id);
		if (record?.secondFactor == null) throw new Error('expected a factor');
		// The secret as the old key would seal it for somebody else.
		const sealer = {
			sealWith: 'k1',
			keys: new Map([['k1', Buffer.from(key(1), 'base64')]]),
		};
		await w.old.store.users.updateUser(
			record.id,
			{
				updatedAt: w.old.clock.now(),
				secondFactor: {
					...record.secondFactor,
					secret: seal(sealer, 'JBSWY3DPEHPK3PXP', 'someone-else'),
				},
			},
			record.version,
		);

		const error = await rejection(
			run({ auth: w.old, user: w.from.user }, { auth: w.neo, user: w.to.user }),
		);

		refused(error, 'secret-unreadable');
		expect((await stored(w.neo, w.to.user.id))?.secondFactor).toBeNull();
		expect(
			await w.neo.store.passkeys?.listUserPasskeys(w.to.user.id as never),
		).toEqual([]);
		expect(
			await w.neo.store.socialLinks?.listUserSocialLinks(w.to.user.id as never),
		).toEqual([]);
	});

	it('a secret sealed with a key the source no longer holds fails closed', async () => {
		const w = await merge();
		const record = await stored(w.old, w.from.user.id);
		if (record?.secondFactor == null) throw new Error('expected a factor');
		await w.old.store.users.updateUser(
			record.id,
			{
				updatedAt: w.old.clock.now(),
				secondFactor: {
					...record.secondFactor,
					secret: 'v1.gone.AAAA.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
				},
			},
			record.version,
		);

		refused(
			await rejection(
				run(
					{ auth: w.old, user: w.from.user },
					{ auth: w.neo, user: w.to.user },
				),
			),
			'secret-unreadable',
		);
	});

	it('a target with its own, different second factor: never replaced', async () => {
		const w = await merge();
		const own = await w.neo.auth.secondFactor.enroll(w.to.user);
		await w.neo.auth.secondFactor.activate(w.to.user, w.neo.codeOf(own.secret));
		const before = await stored(w.neo, w.to.user.id);

		const error = await rejection(
			run({ auth: w.old, user: w.from.user }, { auth: w.neo, user: w.to.user }),
		);

		refused(error, 'second-factor-differs');
		expect(await stored(w.neo, w.to.user.id)).toEqual(before);
		expect(
			await w.neo.store.passkeys?.listUserPasskeys(w.to.user.id as never),
		).toEqual([]);
	});

	it('a passkey whose credential id another user of the target holds', async () => {
		const w = await merge();
		const other = await newAda(w.neo, 'grace@example.test');
		const held = await w.old.store.passkeys?.findPasskey(w.from.credentialId);
		if (held == null) throw new Error('expected a passkey');
		await w.neo.store.passkeys?.insertPasskey({
			...held,
			userId: other.user.id as never,
		});

		const error = await rejection(
			run({ auth: w.old, user: w.from.user }, { auth: w.neo, user: w.to.user }),
		);

		refused(error, 'passkey-held');
		expect(
			(await w.neo.store.passkeys?.findPasskey(w.from.credentialId))?.userId,
		).toBe(other.user.id);
		expect((await stored(w.neo, w.to.user.id))?.secondFactor).toBeNull();
		expect(
			await w.neo.store.socialLinks?.listUserSocialLinks(w.to.user.id as never),
		).toEqual([]);
	});

	it('a social subject another user of the target holds', async () => {
		const w = await merge();
		const other = await newAda(w.neo, 'grace@example.test');
		await w.neo.store.socialLinks?.insertSocialLink({
			provider: 'google',
			accountId: 'google-ada',
			userId: other.user.id as never,
			email: null,
			createdAt: w.neo.clock.now(),
		});

		const error = await rejection(
			run({ auth: w.old, user: w.from.user }, { auth: w.neo, user: w.to.user }),
		);

		refused(error, 'social-link-held');
		expect(
			await w.neo.store.passkeys?.listUserPasskeys(w.to.user.id as never),
		).toEqual([]);
		expect((await stored(w.neo, w.to.user.id))?.password).toBeNull();
	});

	it('a passkey whose rpId the target does not list: it would never sign in', async () => {
		const w = await merge({ neo: { legacy: [] } });

		const error = await rejection(
			run({ auth: w.old, user: w.from.user }, { auth: w.neo, user: w.to.user }),
		);

		refused(error, 'passkey-rpid-unlisted');
		expect((await stored(w.neo, w.to.user.id))?.password).toBeNull();
	});

	it('passkeys on a target without passkeys, and links on one without social', async () => {
		const noPasskeys = await merge({ neo: { passkeys: false } });
		refused(
			await rejection(
				run(
					{ auth: noPasskeys.old, user: noPasskeys.from.user },
					{ auth: noPasskeys.neo, user: noPasskeys.to.user },
				),
			),
			'passkeys-unconfigured',
		);
		const noSocial = await merge({ neo: { social: false } });
		refused(
			await rejection(
				run(
					{ auth: noSocial.old, user: noSocial.from.user },
					{ auth: noSocial.neo, user: noSocial.to.user },
				),
			),
			'social-unconfigured',
		);
	});

	it('a TOTP on a target without a second-factor wiring', async () => {
		const w = await merge({ neo: { totp: false } });

		refused(
			await rejection(
				run(
					{ auth: w.old, user: w.from.user },
					{ auth: w.neo, user: w.to.user },
					{ ...everything, passkeys: false },
				),
			),
			'second-factor-unconfigured',
		);
	});

	it('a provider the target does not configure', async () => {
		const w = await merge();
		const record = await w.old.store.socialLinks?.listUserSocialLinks(
			w.from.user.id as never,
		);
		await w.old.store.socialLinks?.insertSocialLink({
			...(record?.[0] as NonNullable<typeof record>[number]),
			provider: 'github',
			accountId: 'gh-ada',
		});

		refused(
			await rejection(
				run(
					{ auth: w.old, user: w.from.user },
					{ auth: w.neo, user: w.to.user },
				),
			),
			'social-provider-unknown',
		);
	});

	it('a password hash the target cannot verify', async () => {
		const w = await merge();
		const record = await stored(w.old, w.from.user.id);
		if (record?.password == null) throw new Error('expected a password');
		await w.old.store.users.updateUser(
			record.id,
			{
				updatedAt: w.old.clock.now(),
				password: { ...record.password, hash: '$bcrypt$12$abc' },
			},
			record.version,
		);

		refused(
			await rejection(
				run(
					{ auth: w.old, user: w.from.user },
					{ auth: w.neo, user: w.to.user },
				),
			),
			'password-unverifiable',
		);
	});

	it('passkeys beyond maxPerUser of the target', async () => {
		const w = await merge({ neo: { maxPerUser: 1 } });
		const held = await w.old.store.passkeys?.findPasskey(w.from.credentialId);
		if (held == null) throw new Error('expected a passkey');
		await w.neo.store.passkeys?.insertPasskey({
			...held,
			credentialId: 'extra',
			userId: w.to.user.id as never,
			rpId: undefined,
			userHandle: undefined,
		} as never);

		refused(
			await rejection(
				run(
					{ auth: w.old, user: w.from.user },
					{ auth: w.neo, user: w.to.user },
				),
			),
			'passkey-limit',
		);
	});

	it('a passkey on a target that would hold no second factor, unless passkeys sign in alone', async () => {
		const w = await merge({ neo: { firstFactor: false } });

		refused(
			await rejection(
				run(
					{ auth: w.old, user: w.from.user },
					{ auth: w.neo, user: w.to.user },
					{ ...everything, secondFactor: false },
				),
			),
			'passkey-needs-second-factor',
		);
	});

	it('a target whose e-mail is not proved is refused a second factor', async () => {
		const w = await merge();
		const record = await stored(w.neo, w.to.user.id);
		if (record === null) throw new Error('no user');
		await w.neo.store.users.updateUser(
			record.id,
			{ updatedAt: w.neo.clock.now(), emailVerifiedAt: null },
			record.version,
		);

		const error = await rejection(
			run({ auth: w.old, user: w.from.user }, { auth: w.neo, user: w.to.user }),
		);

		expect(error).toMatchObject({ code: 'EMAIL_UNVERIFIED' });
		expect((await stored(w.neo, w.to.user.id))?.password).toBeNull();
	});
});

describe('copyCredentials: options are data, own, and known', () => {
	const sides = async () => {
		const w = await merge();
		return {
			w,
			from: { auth: w.old.auth, user: w.from.user },
			to: { auth: w.neo.auth, user: w.to.user },
		};
	};

	it('refuses an unknown key in take, at the top and in a side', async () => {
		const { from, to } = await sides();

		refused(
			await rejection(
				copyCredentials({
					from,
					to,
					take: { ...everything, tokens: true },
				} as never),
			),
			'invalid-options',
		);
		refused(
			await rejection(
				copyCredentials({ from, to, take: everything, extra: 1 } as never),
			),
			'invalid-options',
		);
		refused(
			await rejection(
				copyCredentials({
					from: { ...from, role: 'x' },
					to,
					take: everything,
				} as never),
			),
			'invalid-options',
		);
	});

	it('refuses a take that is missing a key, not a boolean, empty or all false', async () => {
		const { from, to } = await sides();

		for (const take of [
			{ password: true },
			{ ...everything, password: 'yes' },
			{
				password: false,
				secondFactor: false,
				passkeys: false,
				socialLinks: false,
			},
			null,
			[],
			undefined,
		]) {
			refused(
				await rejection(copyCredentials({ from, to, take } as never)),
				'invalid-options',
			);
		}
	});

	it('does not read take from the prototype', async () => {
		const { from, to } = await sides();
		const polluted = Object.create(everything);

		refused(
			await rejection(copyCredentials({ from, to, take: polluted } as never)),
			'invalid-options',
		);
	});

	it('is not fooled by a polluted Object.prototype', async () => {
		const { w, from, to } = await sides();
		const proto = Object.prototype as Record<string, unknown>;
		proto['password'] = true;
		proto['take'] = everything;
		try {
			refused(
				await rejection(
					copyCredentials({
						from,
						to,
						take: { secondFactor: true, passkeys: false, socialLinks: false },
					} as never),
				),
				'invalid-options',
			);
			const options = Object.create(null) as Record<string, unknown>;
			Object.assign(options, { from, to });
			refused(
				await rejection(copyCredentials(options as never)),
				'invalid-options',
			);
			expect((await stored(w.neo, w.to.user.id))?.secondFactor).toBeNull();
		} finally {
			delete proto['password'];
			delete proto['take'];
		}
	});

	it('refuses an accessor, whose value could change between the check and the write', async () => {
		const { from, to } = await sides();
		let reads = 0;
		const take = {
			password: true,
			secondFactor: false,
			passkeys: false,
			get socialLinks() {
				reads += 1;
				return reads === 1;
			},
		};

		refused(
			await rejection(copyCredentials({ from, to, take } as never)),
			'invalid-options',
		);
	});

	it('refuses an id that is an accessor or not a string, and an auth that is not an object', async () => {
		const { from, to } = await sides();

		refused(
			await rejection(
				copyCredentials({
					from: {
						auth: from.auth,
						user: {
							get id() {
								return 'x';
							},
						},
					},
					to,
					take: everything,
				} as never),
			),
			'invalid-options',
		);
		refused(
			await rejection(
				copyCredentials({
					from: { auth: from.auth, user: { id: 7 } },
					to,
					take: everything,
				} as never),
			),
			'invalid-options',
		);
		refused(
			await rejection(
				copyCredentials({
					from: { auth: 'nope', user: from.user },
					to,
					take: everything,
				} as never),
			),
			'invalid-options',
		);
		refused(
			await rejection(copyCredentials(undefined as never)),
			'invalid-options',
		);
	});

	it('takes the id of a full user the way janus answers one', async () => {
		const w = await merge();

		const report = await copyCredentials({
			from: {
				auth: w.old.auth,
				user:
					(await w.old.auth.signIn({ email: ada.email, password })).user ??
					w.from.user,
			},
			to: { auth: w.neo.auth, user: w.to.user },
			take: {
				password: true,
				secondFactor: false,
				passkeys: false,
				socialLinks: false,
			},
		});

		expect(report.password).toBe('copied');
	});
});
