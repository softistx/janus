import { describe, expect, it } from 'bun:test';
import { GraphQLError } from 'graphql';
import { secondFactorResolvers } from './index';
import {
	ACTIVATE,
	ada,
	adaWithTotp,
	CONFIRM_STEP_UP,
	codeOf,
	DISABLE,
	ENROLL,
	keyOf,
	REGENERATE,
	REQUEST_STEP_UP,
	STATUS,
	setup,
} from './resolvers.fixtures';

const codeOfBody = (out: {
	body: { errors?: { extensions?: Record<string, unknown> }[] };
}) => out.body.errors?.[0]?.extensions?.['code'];

describe('secondFactorResolvers: step-up', () => {
	it('steps up with the app code, and answers when the proof ends', async () => {
		const h = setup({ freshWithin: '10m' });
		const { cookie, secret } = await adaWithTotp(h);
		h.clock.advance(30_000);
		const issued = await h.ask(REQUEST_STEP_UP, { cookie });
		const request = issued.body.data?.['requestStepUp'];
		expect(request.via).toBe('secondFactor');
		expect(issued.headers.get('cache-control')).toBe('no-store');
		const done = await h.ask(
			CONFIRM_STEP_UP,
			{ cookie },
			{ c: request.challenge, k: codeOf(h, secret) },
		);
		const { confirmedAt, confirmedUntil } =
			done.body.data?.['confirmStepUp'] ?? {};
		expect(
			new Date(confirmedUntil).getTime() - new Date(confirmedAt).getTime(),
		).toBe(600_000);
		const viewer = await h.ask(
			`{ viewer { sessionConfirmedUntil secondFactor { enabled } } }`,
			{ cookie },
		);
		expect(viewer.body.data?.['viewer'].sessionConfirmedUntil).toBe(
			confirmedUntil,
		);
		expect(viewer.body.data?.['viewer'].secondFactor.enabled).toBe(true);
	});

	it('mails the step-up code through sendStepUpCode for a user with no factor', async () => {
		const sent: { email: string; code: string }[] = [];
		const h = setup({
			sendStepUpCode: (issued) => {
				sent.push({ email: issued.email, code: issued.code });
			},
		});
		const { cookie } = await ada(h);
		const issued = await h.ask(REQUEST_STEP_UP, { cookie });
		const request = issued.body.data?.['requestStepUp'];
		expect(request.via).toBe('email');
		expect(sent).toHaveLength(1);
		expect(JSON.stringify(issued.body)).not.toContain(sent[0]?.code ?? 'x');
		const done = await h.ask(
			CONFIRM_STEP_UP,
			{ cookie },
			{ c: request.challenge, k: sent[0]?.code as string },
		);
		expect(done.body.data?.['confirmStepUp'].confirmedUntil).toBeNull();
		const again = await h.ask(REQUEST_STEP_UP, { cookie });
		const bad = await h.ask(
			CONFIRM_STEP_UP,
			{ cookie },
			{ c: again.body.data?.['requestStepUp'].challenge, k: '000000' },
		);
		expect(codeOfBody(bad)).toBe('CODE_INVALID');
	});

	it('refuses an e-mailed step-up with no sendStepUpCode, before issuing one', async () => {
		const h = setup();
		const { cookie, user } = await ada(h);
		const out = await h.ask(REQUEST_STEP_UP, { cookie });
		expect(out.body.data).toBeNull();
		expect(out.body.errors?.[0]?.message).toBe('Unexpected error.');
		// nothing was issued: the user's mail counter and live step-up are untouched
		const issued = await h.auth.stepUp.request(user);
		expect(issued.via).toBe('email');
	});
});

describe('secondFactorResolvers: an API key is no session', () => {
	it('refuses every write and requestStepUp to a key, and leaves the owner alone', async () => {
		const h = setup({ sendStepUpCode: () => {} });
		const signed = await adaWithTotp(h);
		const key = await keyOf(h, signed);
		h.clock.advance(30_000);
		const code = codeOf(h, signed.secret);
		const live = await h.auth.stepUp.request(signed.user); // the owner's step-up, live
		for (const [query, variables] of [
			[ENROLL, undefined],
			[ACTIVATE, { c: code }],
			[REGENERATE, { c: code }],
			[DISABLE, { c: code }],
			[REQUEST_STEP_UP, undefined],
			[CONFIRM_STEP_UP, { c: live.challenge, k: code }],
		] as const) {
			const out = await h.ask(query, key, variables);
			expect(codeOfBody(out)).toBe('UNAUTHENTICATED');
		}
		expect(
			(await h.ask(STATUS, { cookie: signed.cookie })).body.data?.[
				'secondFactor'
			].enabled,
		).toBe(true);
		// the owner's step-up was not cancelled by the key's requestStepUp
		const confirmed = await h.ask(
			CONFIRM_STEP_UP,
			{ cookie: signed.cookie },
			{ c: live.challenge, k: code },
		);
		expect(confirmed.body.errors).toBeUndefined();
	});
});

describe('secondFactorResolvers: your policy', () => {
	it('asks a stale session for a step-up before each write, with freshWithin', async () => {
		const h = setup({ freshWithin: '10m' });
		const { cookie, secret } = await adaWithTotp(h);
		h.clock.advance(11 * 60_000);
		const code = codeOf(h, secret);
		for (const [query, variables] of [
			[ENROLL, undefined],
			[ACTIVATE, { c: code }],
			[REGENERATE, { c: code }],
			[DISABLE, { c: code }],
		] as const) {
			const out = await h.ask(query, { cookie }, variables);
			expect(out.status).toBe(403);
			expect(codeOfBody(out)).toBe('STEP_UP_REQUIRED');
		}
	});

	it('runs the guard after the freshness check, and passes its GraphQLError through', async () => {
		const seen: string[] = [];
		const h = setup({
			freshWithin: '10m',
			guard: (action) => {
				seen.push(action);
				if (action === 'disable') {
					throw new GraphQLError('required of this role', {
						extensions: { code: 'FORBIDDEN', http: { status: 403 } },
					});
				}
			},
		});
		const { cookie, secret } = await adaWithTotp(h);
		await h.ask(ENROLL, { cookie }); // refused by the core: active; the guard ran first
		h.clock.advance(30_000);
		const out = await h.ask(DISABLE, { cookie }, { c: codeOf(h, secret) });
		expect(codeOfBody(out)).toBe('FORBIDDEN');
		expect(out.body.errors?.[0]?.message).toBe('required of this role');
		expect(seen).toEqual(['enroll', 'disable']);
		expect(
			(await h.ask(STATUS, { cookie })).body.data?.['secondFactor'].enabled,
		).toBe(true);
		// a stale session never reaches the guard
		h.clock.advance(11 * 60_000);
		await h.ask(ENROLL, { cookie });
		expect(seen).toEqual(['enroll', 'disable']);
	});
});

describe('secondFactorResolvers: wiring', () => {
	const bare = {
		authenticate: async () => null,
		cookie: { serialize: () => '' },
	};

	it('throws when auth carries no secondFactor surface', () => {
		expect(() => secondFactorResolvers({ auth: bare } as never)).toThrow(
			TypeError,
		);
		expect(() =>
			secondFactorResolvers({ auth: bare, type: 'staff' } as never),
		).toThrow(/auth\.staff/);
	});

	it('throws when freshWithin is not a duration string', () => {
		const { auth } = setup();
		expect(() =>
			secondFactorResolvers({ auth, freshWithin: 600 } as never),
		).toThrow(/freshWithin is a duration/);
	});

	it('names the caller when the user type has no step-up', async () => {
		const surface = {
			authenticate: async () => ({
				via: 'session' as const,
				user: { type: 'staff', id: 'u1', hasSecondFactor: true },
				session: {},
				token: 't',
				renewed: false,
			}),
			cookie: { serialize: () => '' },
			secondFactor: {},
		};
		const resolvers = secondFactorResolvers({ auth: surface } as never);
		const ctx = { request: new Request('http://x.test') };
		await expect(
			resolvers.Mutation.requestStepUp(null, {}, ctx),
		).rejects.toThrow(/requestStepUp needs a step-up/);
		await expect(
			resolvers.Mutation.confirmStepUp(
				null,
				{ challenge: 'c', code: '1' },
				ctx,
			),
		).rejects.toThrow(/confirmStepUp needs a step-up/);
	});

	it('looks the surface up under the named type with several user types', async () => {
		const { createMemoryStores, janus, scryptHasher } = await import(
			'@softistx/janus'
		);
		const { z } = await import('zod');
		const several = janus({
			users: {
				patient: {
					schema: z.strictObject({ email: z.email() }),
					password: { login: 'email' },
				},
				staff: {
					schema: z.strictObject({ username: z.string() }),
					password: { login: 'username' },
				},
			},
			store: createMemoryStores(),
			hasher: scryptHasher({ cost: 10 }),
			secondFactor: {
				issuer: 'Clinic',
				keys: [{ id: 'k1', key: Buffer.alloc(32, 1).toString('base64') }],
			},
		});
		expect(() =>
			secondFactorResolvers({ auth: several, type: 'staff' }),
		).not.toThrow();
		expect(() =>
			secondFactorResolvers({ auth: several, type: 'nurse' } as never),
		).toThrow(/auth\.nurse/);
	});
});
