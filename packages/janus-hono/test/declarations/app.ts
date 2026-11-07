// Every middleware an app is made of, behind exported values whose types are
// inferred: a declaration build must be able to name each one through
// `@softistx/janus-hono`, `@softistx/janus` and `hono` alone (TS2883 otherwise).
import {
	createMemoryStores,
	janus,
	type PasskeyVerifier,
	type SocialProvider,
	type StandardSchemaV1,
	scryptHasher,
} from '@softistx/janus';
import {
	createMemoryRelations,
	defineModel,
	fromField,
	permissions,
	when,
} from '@softistx/janus/permissions';
import {
	bindJanus,
	byParam,
	deviceOf,
	fresh,
	janusErrors,
	type PrincipalEnv,
	passkeyRoutes,
	permission,
	provide,
	type SessionEnv,
	sendSession,
	session,
	signOut,
	socialRoutes,
	type UserOfAuth,
} from '@softistx/janus-hono';
import { Hono } from 'hono';
import { createMiddleware } from 'hono/factory';

/** A Standard Schema that takes its value at its word: no validator needed. */
function schema<T>(): StandardSchemaV1<T, T> {
	return {
		'~standard': {
			version: 1,
			vendor: 'fixture',
			validate: (value) => ({ value: value as T }),
		},
	};
}

export const auth = janus({
	users: {
		patient: {
			schema: schema<{ email: string; name: string }>(),
			password: { login: 'email' },
			session: { lifespan: '7d', renewAfter: '1d' },
		},
		staff: {
			schema: schema<{ username: string }>(),
			password: { login: 'username' },
		},
	},
	store: createMemoryStores(),
	hasher: scryptHasher({ cost: 10 }),
});

export const access = permissions({
	model: defineModel({
		subjects: auth.types,
		types: {
			record: {
				related: {
					owners: ['patient'],
					doctors: fromField('doctorId', 'staff'),
				},
				permits: {
					view: ['owners', 'doctors'],
					edit: [when('owners', (ctx: { locked: boolean }) => !ctx.locked)],
				},
			},
		},
	}),
	store: createMemoryRelations(),
});

type MedicalRecord = { id: string; doctorId: string | null; title: string };
declare const find: (id: string) => Promise<MedicalRecord | null>;

export const app = new Hono()
	.use(session(auth), provide({ auth, access }))
	.post('/sign-in', async (c) => {
		const signedIn = await auth.patient.signIn(
			{ email: 'ada@example.test', password: 'pw' },
			{ device: deviceOf(c) },
		);
		return c.json({ id: sendSession(c, auth, signedIn).id });
	})
	.post('/sign-out', async (c) => {
		await signOut(c, auth);
		return c.body(null, 204);
	})
	.get('/me', session(auth, { required: true }), (c) =>
		c.json({ id: c.var.user.id }),
	)
	.delete('/account', session(auth, { required: true }), fresh('10m'), (c) =>
		c.body(null, 204),
	)
	.get(
		'/records/:id',
		permission(access, 'view', 'record', byParam('id', find)),
		(c) => c.json({ title: c.var.object.title }),
	);

app.onError(janusErrors());

export const j = bindJanus({ auth, access });

export const bound = new Hono()
	.use(j.session(), j.provide())
	.post('/sign-in', async (c) => {
		const signedIn = await auth.patient.signIn({
			email: 'ada@example.test',
			password: 'pw',
		});
		return c.json({ id: j.sendSession(c, signedIn).id });
	})
	.post('/sign-out', async (c) => {
		await j.signOut(c);
		return c.body(null, 204);
	})
	.get('/me', j.session({ required: true }), (c) =>
		c.json({ id: c.var.user.id }),
	)
	.get(
		'/records/:id',
		j.permission('view', 'record', byParam('id', find)),
		(c) => c.json({ title: c.var.object.title }),
	);

export const requireStaff = session(auth, { type: 'staff', required: true });

export const errors = janusErrors({ report: () => undefined });

// A route that accepts an API key: the principal is never null, narrowed on `via`.
export const keyed = new Hono().get(
	'/keyed',
	session(auth, { apiKey: true, required: true }),
	(c) =>
		c.json({
			via: c.var.principal.via,
			user: c.var.user.id,
			key: c.var.principal.via === 'apiKey' ? c.var.principal.apiKey.id : null,
			same: c.var.apiKey?.id ?? null,
		}),
);

// The guide's per-key limiter middleware typechecks against the same env.
export const perKey = createMiddleware<
	PrincipalEnv<typeof auth, UserOfAuth<typeof auth>['type'], true>
>(async (c, next) => {
	const { principal } = c.var;
	if (principal.via === 'apiKey' && principal.apiKey.id === '') {
		return c.body(null, 429, { 'Retry-After': '60' });
	}
	await next();
	return undefined;
});
export const limited = new Hono().use(
	session(auth, { apiKey: true, required: true }),
	perKey,
);

// Without `apiKey: true` the route is typed as before: no principal, no key.
export const plain = new Hono<SessionEnv<typeof auth, 'patient', true>>().get(
	'/',
	session(auth, { type: 'patient', required: true }),
	(c) => {
		// @ts-expect-error -- `principal` is only set by `session(auth, { apiKey: true })`.
		c.var.principal;
		// @ts-expect-error -- `apiKey` is only set by `session(auth, { apiKey: true })`.
		c.var.apiKey;
		return c.json({ id: c.var.user.id });
	},
);

// Without `required: true` an API key route's principal stays nullable.
export const optional = new Hono().get(
	'/',
	session(auth, { apiKey: true }),
	(c) => {
		// @ts-expect-error -- `c.var.principal` is possibly `null`.
		const via = c.var.principal.via;
		return c.json({ via });
	},
);

// Social sign-in: the routes, free and bound, nameable by a declaration build.
declare const idp: SocialProvider;
export const socialAuth = janus({
	user: schema<{ email: string; name: string }>(),
	password: { login: 'email' },
	store: createMemoryStores(),
	hasher: scryptHasher({ cost: 10 }),
	social: {
		providers: { idp },
		signUp: (profile) => ({ email: profile.email ?? '', name: 'New' }),
	},
});

export const social = socialRoutes(socialAuth, {
	onSecondFactor: (c) => c.body(null, 202),
	defaultReturnTo: '/home',
});

export const boundSocial = bindJanus({ auth: socialAuth }).socialRoutes({
	onSecondFactor: (c) => c.body(null, 202),
});

export const withSocial = new Hono().route('/auth/social', social);

// Passkeys: the routes, free and bound, nameable by a declaration build.
declare const verifier: PasskeyVerifier;
export const passkeyAuth = janus({
	user: schema<{ email: string; name: string }>(),
	password: { login: 'email' },
	store: createMemoryStores(),
	hasher: scryptHasher({ cost: 10 }),
	secondFactor: { issuer: 'Clinic', keys: [{ id: 'k1', key: 'a'.repeat(44) }] },
	passkeys: {
		rpId: 'example.test',
		rpName: 'Clinic',
		origins: ['https://app.example.test'],
		verifier,
	},
});

export const passkeys = passkeyRoutes(passkeyAuth, { device: {} });

export const boundPasskeys = bindJanus({ auth: passkeyAuth }).passkeyRoutes();

export const withPasskeys = new Hono().route('/auth/passkeys', passkeys);
