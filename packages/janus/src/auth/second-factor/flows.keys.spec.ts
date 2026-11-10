import { describe, expect, it } from 'bun:test';
import { ada, hasher, password, person } from '../../../test/auth';
import { rejection } from '../../../test/rejection';
import { challenged, enrolled, key, setup } from '../../../test/second-factor';
import { janus } from '../janus';
import { createMemoryStores } from '../port/memory';
import type { SealingKey } from '../sealing';

describe('the keys', () => {
	it('opens a secret sealed with an older key, and seals it again with the first', async () => {
		const store = createMemoryStores();
		const before = setup({ store, keys: [{ id: 'old', key: key(1) }] });
		const { secret, user } = await enrolled(before);

		const after = setup({
			store,
			keys: [
				{ id: 'new', key: key(2) },
				{ id: 'old', key: key(1) },
			],
		});
		after.clock.set(before.clock.now());
		await after.auth.secondFactor.confirm(
			await challenged(after.auth),
			after.codeOf(secret),
		);

		expect(
			(await store.users.findUser(user.id))?.secondFactor?.secret,
		).toStartWith('v1.new.');
	});

	it('refuses to sign in a user with a factor when janus() has no keys', async () => {
		const store = createMemoryStores();
		const context = setup({ store });
		await enrolled(context);
		const bare = janus({
			user: person,
			password: { login: 'email' },
			store,
			hasher,
		});

		expect(
			await rejection(bare.signIn({ email: ada.email, password })),
		).toBeInstanceOf(TypeError);
	});

	it('refuses a configuration that cannot seal', () => {
		const base = {
			user: person,
			password: { login: 'email' },
			store: createMemoryStores(),
			hasher,
		} as const;
		expect(() =>
			janus({
				...base,
				secondFactor: { issuer: ' ', keys: [{ id: 'k', key: key(1) }] },
			}),
		).toThrow('janus: secondFactor.issuer must name your application');
		expect(() =>
			janus({
				...base,
				secondFactor: { issuer: 'Clinic', keys: [{ id: 'k', key: 'short' }] },
			}),
		).toThrow('janus: secondFactor.keys: the key "k" is not 32 bytes');
		expect(() =>
			janus({
				...base,
				secondFactor: {
					issuer: 'Clinic',
					keys: [{ id: 'k', key: key(1) }],
					challenge: 'soon' as '5m',
				},
			}),
		).toThrow('secondFactor.challenge');
	});

	it('never echoes an id that looks like key material, and still takes a long id', () => {
		const base = {
			user: person,
			password: { login: 'email' },
			store: createMemoryStores(),
			hasher,
		} as const;
		const material = Buffer.alloc(32, 9).toString('base64url');
		const refusal = (keys: [SealingKey, ...SealingKey[]]) => {
			try {
				janus({ ...base, secondFactor: { issuer: 'Clinic', keys } });
			} catch (error) {
				return (error as Error).message;
			}
			return '';
		};
		// key:id swapped — the id is the key, the "key" is a short id
		expect(refusal([{ id: material, key: 'dev' }])).toContain('entry 1');
		expect(refusal([{ id: material, key: 'dev' }])).not.toContain(material);
		expect(
			refusal([
				{ id: material, key: key(1) },
				{ id: material, key: key(2) },
			]),
		).not.toContain(material);
		// boundary: 42 characters is still an id (echoed), 43 is named by position
		const id42 = 'k'.repeat(42);
		const id43 = 'k'.repeat(43);
		expect(refusal([{ id: id42, key: 'dev' }])).toContain(id42);
		expect(refusal([{ id: id43, key: 'dev' }])).toContain('entry 1');
		expect(refusal([{ id: id43, key: 'dev' }])).not.toContain(id43);
		// devices.keys names the entry by position too
		let devicesMessage = '';
		try {
			janus({ ...base, devices: { keys: [{ id: material, key: 'dev' }] } });
		} catch (error) {
			devicesMessage = (error as Error).message;
		}
		expect(devicesMessage).toContain('devices.keys');
		expect(devicesMessage).toContain('entry 1');
		expect(devicesMessage).not.toContain(material);
		// a legitimate id of 50 characters stays valid
		expect(() =>
			janus({
				...base,
				secondFactor: {
					issuer: 'Clinic',
					keys: [{ id: 'k'.repeat(50), key: key(1) }],
				},
			}),
		).not.toThrow();
	});
});
