import { lstat, readdir, realpath } from 'node:fs/promises';
import { join, sep } from 'node:path';

/**
 * The links to the peer that sit inside the store entries of the named
 * packages' dependencies, not in the packages themselves: any store
 * dependency whose sibling link resolves the locked copy. `@softistx/mongo`
 * peers `mongodb`, `mongodb-memory-server-core` takes it as a plain
 * dependency; either resolves it from its own
 * `node_modules/.bun/<entry>/node_modules`, where pointing the named
 * packages' links does nothing. The scope is not narrowed to peers: a
 * dependency left on the locked copy brings back two copies, and a class
 * from one fails `instanceof` in the other.
 *
 * Only a link that resolves `locked`, the copy the named packages resolve,
 * is answered; another copy is that dependency's own business. Each link is
 * answered once, however many packages reach it.
 */
export async function dependentLinks(
	root: string,
	packageDirs: readonly string[],
	name: string,
	locked: string,
): Promise<string[]> {
	const store = (await realpath(join(root, 'node_modules', '.bun'))) + sep;
	const found = new Set<string>();
	for (const dir of packageDirs) {
		const modules = join(dir, 'node_modules');
		for (const entry of await readdir(modules).catch(() => [])) {
			if (entry.startsWith('.')) continue;
			const names = entry.startsWith('@')
				? (await readdir(join(modules, entry))).map((i) => `${entry}/${i}`)
				: [entry];
			for (const each of names) {
				if (each === name) continue;
				const real = await realpath(join(modules, each)).catch(() => '');
				if (!real.startsWith(store)) continue;
				// `.../node_modules/@x/dep` → `.../node_modules`.
				const beside = join(real, ...each.split('/').map(() => '..'));
				const link = join(beside, name);
				const stat = await lstat(link).catch(() => undefined);
				if (!stat?.isSymbolicLink()) continue;
				if ((await realpath(link).catch(() => '')) === locked) found.add(link);
			}
		}
	}
	return [...found];
}
