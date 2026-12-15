import { describe, expect, it } from 'bun:test';
import { ada } from '../../../test/auth';
import { newAda, oldAda, world } from './copy-credentials.fixtures';
import {
	run,
	stored,
	withoutPassword,
} from './copy-credentials.helpers.fixtures';

const merge = async () => {
	const w = world({ neo: { firstFactor: true } });
	const from = await oldAda(w.old);
	const to = await newAda(w.neo);
	await withoutPassword(w.neo, to.user.id);
	return { ...w, from, to };
};

describe('copyCredentials: idempotent', () => {
	it('a second run copies nothing new, and reports what it skipped', async () => {
		const w = await merge();
		await run(
			{ auth: w.old, user: w.from.user },
			{ auth: w.neo, user: w.to.user },
		);
		const after = await stored(w.neo, w.to.user.id);

		const again = await run(
			{ auth: w.old, user: w.from.user },
			{ auth: w.neo, user: w.to.user },
		);

		expect(again).toEqual({
			password: 'unchanged',
			secondFactor: 'unchanged',
			recoveryCodesReset: false,
			passkeys: { copied: 0, skipped: 1, held: 0, conflicts: 0 },
			socialLinks: { copied: 0, skipped: 1 },
		});
		expect(await stored(w.neo, w.to.user.id)).toEqual(after);
	});

	it('does not write the user again when nothing changed: its version stays', async () => {
		const w = await merge();
		await run(
			{ auth: w.old, user: w.from.user },
			{ auth: w.neo, user: w.to.user },
		);
		const version = (await stored(w.neo, w.to.user.id))?.version;

		await run(
			{ auth: w.old, user: w.from.user },
			{ auth: w.neo, user: w.to.user },
		);

		expect((await stored(w.neo, w.to.user.id))?.version).toBe(version);
	});

	it('a passkey the target already holds is skipped, and its use counter is kept', async () => {
		const w = await merge();
		await run(
			{ auth: w.old, user: w.from.user },
			{ auth: w.neo, user: w.to.user },
		);
		const held = await w.neo.store.passkeys?.findPasskey(w.from.credentialId);
		if (held === null || held === undefined)
			throw new Error('expected a passkey');
		await w.neo.store.passkeys?.recordPasskeyUse(
			held.userId,
			held.credentialId,
			{ counter: 7, backedUp: false, lastUsedAt: w.neo.clock.now() },
			held.counter,
		);

		await run(
			{ auth: w.old, user: w.from.user },
			{ auth: w.neo, user: w.to.user },
		);

		expect(
			(await w.neo.store.passkeys?.findPasskey(w.from.credentialId))?.counter,
		).toBe(7);
	});

	it('a target that kept its own password is told so, and the password is not overwritten', async () => {
		const w = world({ neo: { firstFactor: true } });
		const from = await oldAda(w.old);
		const to = await newAda(w.neo);
		const before = (await stored(w.neo, to.user.id))?.password;

		const report = await run(
			{ auth: w.old, user: from.user },
			{ auth: w.neo, user: to.user },
			{
				password: true,
				secondFactor: false,
				passkeys: false,
				socialLinks: false,
			},
		);

		expect(report.password).toBe('kept-target');
		expect((await stored(w.neo, to.user.id))?.password).toEqual(before);
	});

	it('a source without a password reports none; one without a factor reports none', async () => {
		const w = world({ neo: { firstFactor: true } });
		const { user } = await newAda(w.old, 'nobody@example.test');
		await withoutPassword(w.old, user.id);
		const to = await newAda(w.neo, ada.email);

		const report = await run(
			{ auth: w.old, user },
			{ auth: w.neo, user: to.user },
		);

		expect(report).toMatchObject({
			password: 'none',
			secondFactor: 'none',
			recoveryCodesReset: false,
			passkeys: { copied: 0, skipped: 0, held: 0, conflicts: 0 },
			socialLinks: { copied: 0, skipped: 0 },
		});
	});
});
