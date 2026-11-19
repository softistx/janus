/**
 * Whether npmjs knows the package. Every scope, `@softistx/*` included, is on
 * registry.npmjs.org and needs no token. A network failure answers no.
 */
export async function onRegistry(name: string): Promise<boolean> {
	const res = await fetch(
		`https://registry.npmjs.org/${name.replace('/', '%2F')}`,
		{ method: 'HEAD' },
	).catch(() => null);
	return res?.ok ?? false;
}
