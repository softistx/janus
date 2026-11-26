import { describe, expect, it } from 'bun:test';
import { createMemoryStores, janus, scryptHasher } from '@softistx/janus';
import { z } from 'zod';
import { collect, rejection } from '../../test/collect';
import { email, password } from './flows.fixtures';
import { instrumentJanus } from './index';

const first = '+237600000001';
const moved = '+237600000002';

async function signedIn() {
	const stores = createMemoryStores();
	const auth = instrumentJanus(
		janus({
			users: {
				patient: {
					schema: z.strictObject({
						email: z.email(),
						phone: z.string().optional(),
					}),
					password: { login: 'email' },
					phone: 'phone',
				},
			},
			store: stores,
			hasher: scryptHasher({ cost: 10 }),
		}),
	);
	const created = await auth.patient.create({ email, password });
	const record = await stores.users.findUser(created.id);
	if (record === null) throw new Error('no user');
	await stores.users.updateUser(
		record.id,
		{ emailVerifiedAt: new Date(), updatedAt: new Date() },
		record.version,
	);
	const signed = await auth.patient.signIn({ email, password });
	if (signed.status !== 'signedIn') throw new Error('expected a session');
	return {
		auth,
		user: await auth.patient.get(created.id),
		request: new Headers({ authorization: `Bearer ${signed.token}` }),
	};
}

describe('instrumentJanus(), a changed phone', () => {
	it('writes janus.phone.changed with the user on confirm — never a number, a code nor a challenge', async () => {
		const { auth, user, request } = await signedIn();
		const secrets: string[] = [];
		const { spans, logs } = await collect(async () => {
			const issued = await auth.patient.changePhone.request(user, moved);
			secrets.push(issued.code, issued.challenge);
			await auth.patient.changePhone.confirm(
				request,
				issued.challenge,
				issued.code,
			);
		});

		const changed = logs.filter((log) => log.name === 'janus.phone.changed');
		expect(changed).toHaveLength(1);
		expect(changed[0]?.severity).toBe('info');
		expect(changed[0]?.attributes).toMatchObject({
			'janus.user.type': 'patient',
			'user.id': user.id,
			'janus.phone.proved': true,
		});
		expect(
			spans.find((span) => span.name === 'janus.patient.changePhone.confirm'),
		).toBeDefined();
		const written = JSON.stringify({ spans, logs });
		for (const secret of [first, moved, '600000002', ...secrets]) {
			expect(written).not.toContain(secret);
		}
	});

	it('writes no janus.phone.changed for a refused confirm', async () => {
		const { auth, user, request } = await signedIn();
		const issued = await auth.patient.changePhone.request(user, moved);
		const wrong = issued.code === '000000' ? '111111' : '000000';
		const { logs } = await collect(async () => {
			await rejection(
				auth.patient.changePhone.confirm(request, issued.challenge, wrong),
			);
		});

		expect(logs.some((log) => log.name === 'janus.phone.changed')).toBe(false);
	});

	it('writes janus.phone.changed with proved=false for an update whose patch names the phone — never the number', async () => {
		const { auth, user } = await signedIn();
		const { logs } = await collect(async () => {
			await auth.patient.update(user, { phone: moved });
		});

		const changed = logs.filter((log) => log.name === 'janus.phone.changed');
		expect(changed).toHaveLength(1);
		expect(changed[0]?.attributes).toMatchObject({
			'janus.user.type': 'patient',
			'user.id': user.id,
			'janus.phone.proved': false,
		});
		expect(JSON.stringify(logs)).not.toContain(moved);
	});

	it('writes no janus.phone.changed for an update that leaves the phone out', async () => {
		const { auth, user } = await signedIn();
		const { logs } = await collect(async () => {
			await auth.patient.update(user, {});
		});

		expect(logs.some((log) => log.name === 'janus.phone.changed')).toBe(false);
	});
});
