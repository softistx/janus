/**
 * A move of the e-mail ends what was e-mailed to the user before it: the codes
 * and links are spent before the new address is written, so a move back cannot
 * revive one.
 */

import { describe, expect, it } from 'bun:test';
import { password, writeEmail } from '../../test/auth';
import { rejection } from '../../test/rejection';
import { email, liveApp } from './live-all.fixtures';
import { createMemoryStores } from './port/memory';
import type { JanusStores, TokenKind } from './port/types';

const next = 'lovelace@example.test';
type App = ReturnType<typeof liveApp>;

const moves = {
	update: (app: App, id: string, to: string) =>
		app.auth.patient.update({ id } as never, { email: to }),
	changeEmail: async (app: App, id: string, to: string) => {
		const sent = await app.auth.patient.changeEmail.send({ id } as never, to);
		return app.auth.patient.changeEmail.confirm(sent.token);
	},
};
const paths = ['update', 'changeEmail'] as const;

/** A link and a code asked for `address`. */
async function pending(app: App, address = email) {
	return { link: await app.link(address), code: await app.code(address) };
}

type Pending = Awaited<ReturnType<typeof pending>>;

async function expectRefused(app: App, { link, code }: Pending, as: string) {
	expect(
		await rejection(app.auth.patient.magicLink.confirm(link.token)),
	).toMatchObject({ code: as });
	expect(
		await rejection(
			app.auth.patient.signInCode.confirm(code.challenge, code.code),
		),
	).toMatchObject({ code: as });
}

async function expectUsable(app: App, { link, code }: Pending) {
	expect((await app.auth.patient.magicLink.confirm(link.token)).status).toBe(
		'signedIn',
	);
	expect(
		(await app.auth.patient.signInCode.confirm(code.challenge, code.code))
			.status,
	).toBe('signedIn');
}

/** The reference stores, where spending a kind of `failing` is an outage. */
function failingSpends(failing: Set<TokenKind>): JanusStores {
	const stores = createMemoryStores();
	return {
		...stores,
		tokens: {
			...stores.tokens,
			async spendUserTokens(...args) {
				if (failing.has(args[1])) throw new Error('connect ECONNREFUSED');
				return stores.tokens.spendUserTokens(...args);
			},
		},
	};
}

describe.each(paths)('e-mailed sign-ins, and a move by %s', (path) => {
	const move = moves[path];

	it('refuses the link and the code of the address left, moved back to', async () => {
		const app = liveApp();
		const { user } = await app.signUp();
		const old = await pending(app);

		await move(app, user.id, next);
		await move(app, user.id, email);

		await expectRefused(app, old, 'TOKEN_SPENT');
		await expectUsable(app, await pending(app));
	});

	it.each(['signInCode', 'magicLink'] as const)(
		'leaves the e-mail where it was when the %s spend fails, and can be asked again',
		async (kind) => {
			const failing = new Set<TokenKind>();
			const app = liveApp({ store: failingSpends(failing) });
			const { user } = await app.signUp();
			const old = await pending(app);
			failing.add(kind);

			expect(await rejection(move(app, user.id, next))).toMatchObject({
				code: 'STORE_FAILED',
			});
			expect((await app.auth.patient.get(user.id)).email).toBe(email);

			failing.clear();
			expect((await move(app, user.id, next)).email).toBe(next);
			await move(app, user.id, email);
			await expectRefused(app, old, 'TOKEN_SPENT');
		},
	);

	it('has spent them when the write is then refused', async () => {
		const app = liveApp();
		const { user } = await app.signUp();
		const old = await pending(app);
		// Held by nobody when the change is asked, taken before it is written.
		const taking = () =>
			app.auth.patient.signUp({ email: next, password } as never);
		const attempt =
			path === 'update'
				? async () => {
						await taking();
						return move(app, user.id, next);
					}
				: async () => {
						const sent = await app.auth.patient.changeEmail.send(user, next);
						await taking();
						return app.auth.patient.changeEmail.confirm(sent.token);
					};

		expect(await rejection(attempt())).toMatchObject({ code: 'LOGIN_TAKEN' });

		expect((await app.auth.patient.get(user.id)).email).toBe(email);
		await expectRefused(app, old, 'TOKEN_SPENT');
	});
});

describe('e-mailed sign-ins, and what moves nothing', () => {
	it('keeps them over an update that leaves the address alone', async () => {
		const app = liveApp();
		const { user } = await app.signUp();
		const held = await pending(app);

		await app.auth.patient.update(user, {});
		await app.auth.patient.update(user, { email: email.toUpperCase() });

		await expectUsable(app, held);
	});

	it('spends nothing on an update that is refused before the write', async () => {
		const app = liveApp();
		const { user } = await app.signUp();
		const held = await pending(app);

		expect(
			await rejection(app.auth.patient.update(user, { email: 'nobody' })),
		).toMatchObject({ code: 'USER_INVALID' });
		expect(
			await rejection(
				app.auth.patient.update(
					user,
					{ email: next },
					{ ifVersion: user.version + 9 },
				),
			),
		).toMatchObject({ code: 'VERSION_CONFLICT' });

		await expectUsable(app, held);
	});

	it('spends nothing on a change token that is unknown, lapsed or spent', async () => {
		const app = liveApp();
		const { user } = await app.signUp();
		const { changeEmail } = app.auth.patient;
		const lapsed = await changeEmail.send(user, next);
		app.clock.advance(7 * 24 * 3_600_000);
		const held = await pending(app);

		expect(await rejection(changeEmail.confirm('nope'))).toMatchObject({
			code: 'TOKEN_UNKNOWN',
		});
		expect(await rejection(changeEmail.confirm(lapsed.token))).toMatchObject({
			code: 'TOKEN_EXPIRED',
		});
		expect(await rejection(changeEmail.confirm(lapsed.token))).toMatchObject({
			code: 'TOKEN_SPENT',
		});

		await expectUsable(app, held);
	});

	it('keeps the change token single-use when the spend before it fails', async () => {
		const failing = new Set<TokenKind>();
		const app = liveApp({ store: failingSpends(failing) });
		const { user } = await app.signUp();
		const { changeEmail } = app.auth.patient;
		const sent = await changeEmail.send(user, next);
		failing.add('magicLink');

		expect(await rejection(changeEmail.confirm(sent.token))).toMatchObject({
			code: 'STORE_FAILED',
		});

		failing.clear();
		expect(await rejection(changeEmail.confirm(sent.token))).toMatchObject({
			code: 'TOKEN_SPENT',
		});
		expect((await app.auth.patient.get(user.id)).email).toBe(email);
		expect((await moves.changeEmail(app, user.id, next)).email).toBe(next);
	});
});

describe('e-mailed sign-ins, and an address written past janus', () => {
	it('refuses them as stale while the address differs', async () => {
		const app = liveApp();
		const { user } = await app.signUp();
		const old = await pending(app);

		await writeEmail(app.store, user.id, next);

		await expectRefused(app, old, 'TOKEN_STALE');
	});
});
