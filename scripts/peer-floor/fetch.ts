const NPM = 'https://registry.npmjs.org';
const SOFTISTX = 'https://npm.softistx.com';

/** `@softistx/*` are on npm.softistx.com and need `$NPM_REGISTRY_TOKEN`; the rest on npm. */
function registryFor(name: string): { url: string; headers: HeadersInit } {
	if (!name.startsWith('@softistx/')) return { url: NPM, headers: {} };
	const token = process.env['NPM_REGISTRY_TOKEN'];
	if (!token) throw new Error(`${name}: NPM_REGISTRY_TOKEN is not set`);
	return { url: SOFTISTX, headers: { authorization: `Bearer ${token}` } };
}
/** A registry that does not answer fails the step, not the job's timeout. */
const TIMEOUT_MS = 60_000;

/** Whether `bytes` match an npm `sha512-<base64>` integrity. Pure. */
export function matchesIntegrity(
	integrity: string,
	bytes: Uint8Array,
): boolean {
	const [algorithm, expected] = integrity.split('-', 2);
	if (algorithm !== 'sha512' || !expected) return false;
	const hasher = new Bun.CryptoHasher('sha512');
	hasher.update(bytes);
	return hasher.digest('base64') === expected;
}

/** The published tarball of `name@version`, checked against its integrity. */
export async function download(
	name: string,
	version: string,
): Promise<Uint8Array> {
	const signal = AbortSignal.timeout(TIMEOUT_MS);
	const { url, headers } = registryFor(name);
	type Dist = { tarball: string; integrity: string };
	// The packument is read for npm.softistx.com, the per-version document for npm's.
	const softistx = url === SOFTISTX;
	const meta = await fetch(
		softistx
			? `${url}/${name.replace('/', '%2F')}`
			: `${url}/${name}/${version}`,
		{
			signal,
			headers,
		},
	);
	if (!meta.ok) throw new Error(`${name}@${version}: registry ${meta.status}`);
	const body = (await meta.json()) as
		| { dist: Dist }
		| { versions?: Record<string, { dist: Dist }> };
	const dist = softistx
		? (body as { versions?: Record<string, { dist: Dist }> }).versions?.[
				version
			]?.dist
		: (body as { dist: Dist }).dist;
	if (!dist) throw new Error(`${name}@${version}: not in the registry`);
	const tarball = await fetch(dist.tarball, {
		signal,
		headers: new URL(dist.tarball).origin === url ? headers : {},
	});
	if (!tarball.ok) {
		throw new Error(`${dist.tarball}: registry ${tarball.status}`);
	}
	const bytes = new Uint8Array(await tarball.arrayBuffer());
	if (!matchesIntegrity(dist.integrity, bytes)) {
		throw new Error(`${dist.tarball} does not match ${dist.integrity}`);
	}
	return bytes;
}
