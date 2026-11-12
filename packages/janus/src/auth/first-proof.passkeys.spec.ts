import { describe, expect, it } from 'bun:test';
import { ada, password, signUpProved } from '../../test/auth';
import {
	setup,
	signedInWithoutTotp,
	signedInWithTotp,
	withPasskey,
} from '../../test/passkeys';
import { StoreFailure } from '../errors/janus-error';
import type { UserEvent } from './events';
import { createMemoryStores } from './port/memory';
import type { JanusStores } from './port/types';

/** The reference stores whose passkey sweep and listing fail for the first `failures` calls once armed. */
function flaky(failures: number) {
	const store = createMemoryStores();
	const passkeys = store.passkeys;
	if (passkeys === undefined) throw new Error('expected a passkey store');
	let armed = false;
	let left = failures;
	const down = () => {
		if (armed && left > 0) {
			left -= 1;
			throw new StoreFailure('passkeys down', { cause: null });
		}
	};
	const failing: JanusStores = {
		...store,
		passkeys: {
			...passkeys,
			async listUserPasskeys(userId) {
				down();
				return passkeys.listUserPasskeys(userId);
			},
			async deleteUserPasskeys(userId) {
				down();
				return passkeys.deleteUserPasskeys(userId);
			},
		},
	};
	return Object.assign(failing, {
		base: store,
		arm() {
			armed = true;
		},
	});
}

async function confirmCode(auth: ReturnType<typeof setup>['auth']) {
	const issued = await auth.signInCode.request(ada.email);
	if (issued === null) throw new Error('expected a code');
	return auth.signInCode.confirm(issued.challenge, issued.code);
}

describe('a first proof by e-mail, and a squatter’s passkeys', () => {
	it('removes them, and says so', async () => {
		const received: UserEvent[] = [];
		const context = setup({ events: (event) => void received.push(event) });
		const { user } = await withPasskey(context, 'cred-1', { unproved: true });
		received.length = 0;

		expect((await confirmCode(context.auth)).status).toBe('signedIn');

		expect(await context.auth.passkeys.list(user)).toEqual([]);
		expect(received.map((event) => event.type)).toContain(
			'user.passkeyRemoved',
		);
	});

	it('lets a squatter register no first-factor passkey at all: the address is unproved', async () => {
		const context = setup({ firstFactor: true });
		await context.auth.signUp({ ...ada, password });
		const signed = await context.auth.signIn({ email: ada.email, password });
		if (signed.status === 'secondFactor') throw new Error('no TOTP yet');

		await expect(
			context.auth.passkeys.registrationOptions(signed.user),
		).rejects.toMatchObject({ code: 'EMAIL_UNVERIFIED' });
	});

	it('sweeps them all the same when listing them fails once', async () => {
		const store = flaky(1);
		const context = setup({ store });
		const { user } = await withPasskey(context, 'cred-1', { unproved: true });
		store.arm();

		await expect(confirmCode(context.auth)).rejects.toMatchObject({
			code: 'STORE_FAILED',
		});

		expect(await store.base.passkeys?.listUserPasskeys(user.id)).toEqual([]);
	});

	it('leaves none behind when the removal after the write fails: the next TOTP activation sweeps them', async () => {
		const store = flaky(2);
		const context = setup({ store });
		const { user } = await withPasskey(context, 'cred-1', { unproved: true });
		store.arm();

		await expect(confirmCode(context.auth)).rejects.toMatchObject({
			code: 'STORE_FAILED',
		});
		expect(await store.base.passkeys?.listUserPasskeys(user.id)).toHaveLength(
			1,
		);

		// The owner later enrols and activates a TOTP of their own.
		const { secret } = await context.auth.secondFactor.enroll(user);
		await context.auth.secondFactor.activate(user, context.codeOf(secret));

		expect(await store.base.passkeys?.listUserPasskeys(user.id)).toEqual([]);
	});

	it('activates nothing when the sweep before the write fails: no factor is active and no event is sent', async () => {
		const received: UserEvent[] = [];
		const store = flaky(1);
		const context = setup({
			store,
			events: (event) => void received.push(event),
		});
		const { user } = await signedInWithoutTotp(context);
		const { secret } = await context.auth.secondFactor.enroll(user);
		store.arm();

		await expect(
			context.auth.secondFactor.activate(user, context.codeOf(secret)),
		).rejects.toMatchObject({ code: 'STORE_FAILED' });
		expect(
			received.filter((event) => event.type === 'user.secondFactorEnabled'),
		).toEqual([]);

		// Still waiting, not active: the same code now activates it.
		const issued = await context.auth.secondFactor.activate(
			user,
			context.codeOf(secret),
		);
		expect(issued.recoveryCodes.length).toBeGreaterThan(0);
	});

	it('is not touched without passkeys on the account', async () => {
		const context = setup();
		await signUpProved(context.auth, { ...ada, password });
		expect((await confirmCode(context.auth)).status).toBe('signedIn');
		void signedInWithTotp;
	});
});
