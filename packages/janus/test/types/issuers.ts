/**
 * `createJanusIssuers`: a missing `resolve` or `build`, a key whose `version`
 * is no string, and `forRequest` read without its `null`. Cases 1–4 of the four
 * in this file. The shapes that must keep compiling follow the refusals.
 */

import { z } from 'zod';
import {
	createJanusIssuers,
	createMemoryStores,
	janus,
	scryptHasher,
} from '../../src/index';

const build = () =>
	janus({
		user: z.object({ email: z.email() }),
		password: { login: 'email' },
		store: createMemoryStores(),
		hasher: scryptHasher(),
	});

// ── 1. No resolve ────────────────────────────────────────────────────────
// @ts-expect-error which issuer a request is for is required
createJanusIssuers({ build });

// ── 2. No build ──────────────────────────────────────────────────────────
// @ts-expect-error how to build an issuer's instance is required
createJanusIssuers({ resolve: () => null });

// ── 3. A version that is no string ───────────────────────────────────────
createJanusIssuers({
	// @ts-expect-error version is a string: an updatedAt number must be String()ed
	resolve: () => ({ issuer: 'a', version: 1 }),
	build,
});

// ── 4. The instance read without its null ────────────────────────────────
async function unknownIssuer(request: Request) {
	const issuers = createJanusIssuers({
		resolve: () => ({ issuer: 'a', version: '1' }),
		build,
	});
	const auth = await issuers.forRequest(request);
	// @ts-expect-error null means no such issuer: check it first
	await auth.signIn({ email: 'a@b.test', password: 'secret123' });
}

// ── Shapes that must keep compiling ──────────────────────────────────────
// The instance is not widened: the configuration's types reach the caller.
async function allowed(request: Request) {
	const issuers = createJanusIssuers({
		resolve: (r) => ({ issuer: r.url, version: 'v1', extra: 1 }),
		build: (tenant) => {
			const extra: number = tenant.extra;
			return extra > 0 ? build() : build();
		},
		cache: { max: 10, idle: '30m' },
	});
	const auth = await issuers.forRequest(request);
	if (auth !== null) await auth.signIn({ email: 'a@b.test', password: 'x' });
	issuers.evict('a');
}

export { allowed, unknownIssuer };
