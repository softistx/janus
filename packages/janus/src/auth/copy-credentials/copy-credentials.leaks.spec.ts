import { describe, expect, it } from 'bun:test';
import { rejection } from '../../../test/rejection';
import type { UserEvent } from '../events';
import { newAda, oldAda, world } from './copy-credentials.fixtures';
import {
	run,
	stored,
	withoutPassword,
} from './copy-credentials.helpers.fixtures';

/** Every secret-ish string a copy touches: hashes, seeds, sealed forms, codes, ids. */
async function sensitive(
	w: Awaited<ReturnType<typeof setup>>,
): Promise<string[]> {
	const source = await stored(w.old, w.from.user.id);
	const out = [
		source?.password?.hash ?? '',
		source?.secondFactor?.secret ?? '',
		w.from.secret,
		w.from.credentialId,
		'google-ada',
		`key-of-${w.from.credentialId}`,
		...w.from.recoveryCodes,
		...(source?.secondFactor?.recoveryCodes ?? []),
	];
	return out.filter((one) => one !== '');
}

async function setup() {
	const events: UserEvent[] = [];
	const w = world({
		neo: { firstFactor: true, events: (event) => void events.push(event) },
	});
	const from = await oldAda(w.old);
	const to = await newAda(w.neo);
	await withoutPassword(w.neo, to.user.id);
	return { ...w, from, to, events };
}

describe('copyCredentials: nothing secret in what it answers', () => {
	it('the report holds counts and states, and no secret, hash, seed or id', async () => {
		const w = await setup();
		const report = await run(
			{ auth: w.old, user: w.from.user },
			{ auth: w.neo, user: w.to.user },
		);
		const text = JSON.stringify(report);

		for (const secret of await sensitive(w)) expect(text).not.toContain(secret);
		expect(Object.keys(report).sort()).toEqual([
			'passkeys',
			'password',
			'recoveryCodesReset',
			'secondFactor',
			'socialLinks',
		]);
	});

	it('emits no event: the copy is an operator action with nothing to tell a listener', async () => {
		const w = await setup();
		const before = w.events.length;

		await run(
			{ auth: w.old, user: w.from.user },
			{ auth: w.neo, user: w.to.user },
		);

		expect(w.events.slice(before)).toEqual([]);
	});

	it('a refusal names no secret, hash, seed or credential id', async () => {
		const w = await setup();
		const other = await newAda(w.neo, 'grace@example.test');
		const held = await w.old.store.passkeys?.findPasskey(w.from.credentialId);
		if (held == null) throw new Error('expected a passkey');
		await w.neo.store.passkeys?.insertPasskey({
			...held,
			userId: other.user.id as never,
		});
		const refusals = [
			await rejection(
				run(
					{ auth: w.old, user: w.from.user },
					{ auth: w.neo, user: w.to.user },
				),
			),
			await rejection(
				run(
					{ auth: w.old, user: w.from.user },
					{ auth: w.old, user: w.from.user },
				),
			),
		];

		for (const refusal of refusals) {
			const text = `${(refusal as Error).message} ${JSON.stringify(refusal)} ${(refusal as Error).stack ?? ''}`;
			for (const secret of await sensitive(w))
				expect(text).not.toContain(secret);
		}
	});

	it('logs nothing', async () => {
		const w = await setup();
		const seen: unknown[][] = [];
		const originals = {
			log: console.log,
			warn: console.warn,
			error: console.error,
			info: console.info,
		};
		for (const name of Object.keys(originals) as (keyof typeof originals)[]) {
			console[name] = (...args: unknown[]) => void seen.push(args);
		}
		try {
			await run(
				{ auth: w.old, user: w.from.user },
				{ auth: w.neo, user: w.to.user },
			);
		} finally {
			Object.assign(console, originals);
		}

		expect(seen).toEqual([]);
	});

	it('what is stored on the target is sealed or hashed, and never the plain seed', async () => {
		const w = await setup();
		await run(
			{ auth: w.old, user: w.from.user },
			{ auth: w.neo, user: w.to.user },
		);
		const dump = JSON.stringify(await stored(w.neo, w.to.user.id));

		expect(dump).not.toContain(w.from.secret);
		for (const code of w.from.recoveryCodes) expect(dump).not.toContain(code);
	});
});
