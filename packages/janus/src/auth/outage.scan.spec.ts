import { describe, expect, it } from 'bun:test';
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';

/**
 * The files allowed a `catch`: the shared guard, outage.ts, sealing.ts —
 * whose one catch wraps a decipher, never a store, and throws — and
 * events.ts and invitations/events.ts, whose one catch wraps the
 * application's listener, never a store, and warns — and social/provider-call.ts, whose one catch wraps a
 * social provider's call, never a store, and throws — and
 * devices/cookie.ts, whose one catch wraps a percent-decoding, never a store —
 * and sealer-for.ts, whose one catch wraps a decipher, never a store, and
 * answers `null` — and issuers/create.ts, whose one catch wraps the application's `build`,
 * never a store, and only evicts the failed entry (the caller still gets the rejection),
 * and api-keys/create/service-checks.ts, whose one catch wraps a `JSON.stringify` of the
 * caller's details, never a store, and refuses, and
 * signed-token.ts, whose one catch wraps a `JSON.parse` of the token's own body,
 * never a store, and answers `null` — and social/profile.ts, whose one catch wraps
 * `new URL` of the provider's picture, never a store, and answers `undefined` —
 * and users/sign-in.ts, whose one catch wraps `refuseAfterPassword`, a check
 * of the record already read, never a store, and rethrows after padding.
 */
const GUARD = join(import.meta.dir, '..', 'stores', 'guard.ts');
const OUTAGE = join(import.meta.dir, 'outage.ts');
const SEALING = join(import.meta.dir, 'sealing.ts');
const EVENTS = join(import.meta.dir, 'events.ts');
const INVITATION_EVENTS = join(import.meta.dir, 'invitations', 'events.ts');
const PROVIDER = join(import.meta.dir, 'social', 'provider-call.ts');
const DEVICE_COOKIE = join(import.meta.dir, 'devices', 'cookie.ts');
const ISSUERS = join(import.meta.dir, 'issuers', 'create.ts');
const SEALER_FOR = join(import.meta.dir, 'sealer-for.ts');
const SERVICE_KEY = join(
	import.meta.dir,
	'api-keys',
	'create',
	'service-checks.ts',
);
/** `JSON.parse` of a signed token's own body: no store is called. */
const SIGNED_TOKEN = join(import.meta.dir, 'signed-token.ts');
/** `new URL` of the provider's picture: a malformed one is dropped, no store is called. */
const PROFILE = join(import.meta.dir, 'social', 'profile.ts');
/** `refuseAfterPassword`: a pure check on the record in hand; the catch pads, then rethrows. */
const SIGN_IN = join(import.meta.dir, 'users', 'sign-in.ts');
const ALLOWED = new Set([
	GUARD,
	OUTAGE,
	SEALING,
	EVENTS,
	INVITATION_EVENTS,
	PROVIDER,
	DEVICE_COOKIE,
	ISSUERS,
	SEALER_FOR,
	SERVICE_KEY,
	SIGNED_TOKEN,
	PROFILE,
	SIGN_IN,
]);

/** The body of every `catch` in a file, comments out, whitespace collapsed. */
async function catchBodies(path: string): Promise<string[]> {
	const source = await Bun.file(path).text();
	return [...source.matchAll(/catch \((\w+)\) \{([^}]*)\}/g)].map((match) =>
		(match[2] ?? '')
			.replace(/\/\/.*$/gm, '')
			.replace(/\s+/g, ' ')
			.trim(),
	);
}

describe('the scan: no catch around a store call, in auth, permissions or stores, anywhere but the guard and outage.ts', () => {
	// The failure this whole design exists to prevent is a single careless
	// `catch { return null }`. So this spec reads the source and refuses any
	// `catch` — and any two-argument `.then`, the same thing spelled
	// differently — in the core outside the guard and `outage.ts`.
	it('finds none', async () => {
		const offenders: string[] = [];

		const walk = async (dir: string): Promise<void> => {
			for (const entry of await readdir(dir, { withFileTypes: true })) {
				const path = join(dir, entry.name);
				if (entry.isDirectory()) {
					await walk(path);
				} else if (
					entry.name.endsWith('.ts') &&
					!entry.name.endsWith('.spec.ts') &&
					!ALLOWED.has(path)
				) {
					offenders.push(
						...forbiddenIn(await Bun.file(path).text()).map(
							(line) => `${path}:${line}`,
						),
					);
				}
			}
		};
		await walk(import.meta.dir);
		// The permission engine keeps the same invariant: a denial is false,
		// and a failure throws — so no catch there either.
		await walk(join(import.meta.dir, '..', 'permissions'));
		await walk(join(import.meta.dir, '..', 'stores'));

		expect(offenders).toEqual([]);
	});

	it('sees a two-argument then however it is spelled — measured: the first regex missed two', () => {
		// A mutation of the permission engine, `.then((x) => x, () => false)`
		// around a store call, passed the line-by-line regex: it stopped at the
		// first `)`, and a call split over lines never matched at all.
		expect(forbiddenIn('store.has(t).then((x) => x, () => false);')).toEqual([
			1,
		]);
		expect(
			forbiddenIn('store.has(t).then(\n\t(x) => x,\n\t() => false,\n);'),
		).toEqual([1]);
		expect(forbiddenIn('try { a() } catch { return null }')).toEqual([1]);
		// One argument, even with the trailing comma a formatter writes.
		expect(forbiddenIn('p.then((x) => f(x, y));')).toEqual([]);
		expect(forbiddenIn('p.then(\n\t(x) => f(x, y),\n);')).toEqual([]);
		// Comments quote the forbidden line in order to forbid it.
		expect(
			forbiddenIn('// never catch { return null }\n/* .then(a, b) */'),
		).toEqual([]);
	});

	it("and of the allowed, the guard's always rethrows and outage.ts's absorb one named conflict each", async () => {
		// Every catch and two-argument then, bound or not: one each, no more —
		// outage.ts has two, one per named conflict it absorbs.
		for (const path of ALLOWED) {
			expect(forbiddenIn(await Bun.file(path).text())).toHaveLength(
				path === OUTAGE ? 2 : 1,
			);
		}

		const guard = await catchBodies(GUARD);
		expect(guard).toHaveLength(1);
		expect(guard[0]).toContain('throw');
		expect(guard[0]).not.toContain('return');

		// unlessVersionConflict's: `null` for a version conflict, and nothing
		// else — every other rejection rethrown. Held to the letter, so a
		// widened condition is a failing spec and a reviewed change.
		const outage = await catchBodies(OUTAGE);
		// unlessLoginTaken's: the conflict on a login handed back as a value,
		// and nothing else — every other rejection rethrown.
		expect(outage).toEqual([
			"if (error instanceof StoreConflict && error.on === 'version') return null; throw error;",
			"if (error instanceof StoreConflict && error.on === 'login') return error; throw error;",
		]);

		// callProvider's: the try holds the provider's call alone, and the
		// catch only throws — a JanusError as it is, anything else as
		// PROVIDER_ERROR — never an answer.
		const provider = await catchBodies(PROVIDER);
		expect(provider).toHaveLength(1);
		expect(provider[0]).toContain('throw providerFailure(');
		expect(provider[0]).not.toContain('return');
		const providerSource = await Bun.file(PROVIDER).text();
		expect(
			providerSource
				.slice(
					providerSource.indexOf('try {'),
					providerSource.indexOf('} catch'),
				)
				.replace(/\s+/g, ' ')
				.trim(),
		).toBe('try { return await call();');

		// sign-in's: the try holds `refuseAfterPassword` alone, and the catch
		// only waits, then throws what it caught — never an answer.
		const signIn = await catchBodies(SIGN_IN);
		expect(signIn).toHaveLength(1);
		expect(signIn[0]).toContain('throw error');
		expect(signIn[0]).not.toContain('return');
		const signInSource = await Bun.file(SIGN_IN).text();
		expect(
			signInSource
				.slice(signInSource.indexOf('try {'), signInSource.indexOf('} catch'))
				.replace(/\s+/g, ' ')
				.trim(),
		).toBe('try { refuseAfterPassword(type, record, where);');

		// the profile's picture check: the try holds `new URL` and the URL's own
		// checks, the catch answers `undefined`, nothing else; and the file
		// reaches no store.
		const profileSource = await Bun.file(PROFILE).text();
		expect(
			profileSource
				.slice(profileSource.indexOf('} catch {'))
				.split('}')[1]
				?.replace(/\s+/g, ' ')
				.trim(),
		).toBe('catch { return undefined;');
		expect(
			profileSource.slice(
				profileSource.indexOf('try {'),
				profileSource.indexOf('} catch {'),
			),
		).not.toMatch(/\bawait\b/);
		expect(
			[...profileSource.matchAll(/from '([^']+)'/g)]
				.map((m) => m[1] as string)
				.filter((i) => /\/port(\/|$)|\/stores\/(?!storable$)/.test(i)),
		).toEqual([]);

		// sealerFor's unseal: the try holds the decipher alone and the catch
		// answers `null`, nothing else; and the file reaches no store.
		const sealerSource = await Bun.file(SEALER_FOR).text();
		expect(
			sealerSource
				.slice(
					sealerSource.indexOf('try {'),
					sealerSource.indexOf('} catch {') +
						'} catch { return null; }'.length +
						8,
				)
				.replace(/\s+/g, ' ')
				.trim()
				.slice(
					0,
					"try { return unseal(sealer, sealed, id, 'sealerFor').plain; } catch { return null; }"
						.length,
				),
		).toBe(
			"try { return unseal(sealer, sealed, id, 'sealerFor').plain; } catch { return null; }",
		);
		const imports = [...sealerSource.matchAll(/from '([^']+)'/g)].map(
			(m) => m[1] as string,
		);
		expect(
			imports.filter((i) => /\/port(\/|$)|\/stores\/(?!storable$)/.test(i)),
		).toEqual([]);
		expect(imports).toContain('../stores/storable');

		// emit's: the try holds the listener alone — a store call moved
		// inside it would be caught too — and the catch warns, and nothing
		// else. Both held to the letter, from `try {` to the end of emit, the
		// last function of the file.
		const events = await Bun.file(EVENTS).text();
		expect(
			events.slice(events.indexOf('try {')).replace(/\s+/g, ' ').trim(),
		).toBe(
			// biome-ignore lint/suspicious/noTemplateCurlyInString: the source, verbatim
			"try { await listener(event); } catch (failure) { process.emitWarning( `janus: the events listener failed on ${type} ${event.id} for user ${user.id}: ${failure instanceof Error ? failure.name : typeof failure}`, { code: 'JANUS_EVENT_FAILED' }, ); } }",
		);
	});
});

/**
 * The lines, 1-based, holding a `catch` or a two-argument `.then` — the same
 * thing spelled differently. Comments are blanked first, line breaks kept, and
 * each `.then(` is read to its closing parenthesis, so neither a parameter in
 * parentheses nor a call split over lines hides its second argument.
 */
function forbiddenIn(text: string): number[] {
	const source = text
		.replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, ' '))
		.replace(/\/\/[^\n]*/g, (comment) => ' '.repeat(comment.length));
	const lineAt = (index: number) => source.slice(0, index).split('\n').length;
	const lines = new Set<number>();

	for (const match of source.matchAll(/\bcatch\b/g))
		lines.add(lineAt(match.index));

	for (const match of source.matchAll(/\.then\(/g)) {
		let depth = 0;
		const commas: number[] = [];
		for (let i = match.index + match[0].length; i < source.length; i += 1) {
			const char = source[i];
			if (char === '(' || char === '[' || char === '{') depth += 1;
			else if (char === ')' || char === ']' || char === '}') {
				if (depth === 0) {
					// An argument after a comma is a second argument; a comma
					// followed only by whitespace is a formatter's trailing one.
					const ends = [...commas.slice(1), i];
					if (
						commas.some((at, k) => source.slice(at + 1, ends[k]).trim() !== '')
					) {
						lines.add(lineAt(match.index));
					}
					break;
				}
				depth -= 1;
			} else if (char === ',' && depth === 0) commas.push(i);
		}
	}

	return [...lines].sort((a, b) => a - b);
}
