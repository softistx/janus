/** The surface of a user type on `auth`, shared by the passkey and second-factor modules. */

export interface SurfaceSpec<Api extends object> {
	/** The caller's name for its error messages, e.g. `passkeyResolvers`. */
	readonly name: string;
	/** The key that is on `auth` itself when it holds one user type. */
	readonly key: keyof Api;
	/** Whether the holder has everything the caller needs. */
	readonly complete: (holder: Partial<Api> | undefined) => boolean;
	/** The message tail when `auth` is the holder, after `<name>(): `. */
	readonly missing: string;
	/** The message tail when `auth[type]` is the holder, after `<name>(): `. */
	readonly missingOf: (type: string) => string;
}

/** The surface of the user type: the instance itself with one type, `auth[type]` with several. */
export function apiOf<Api extends object>(
	auth: object,
	type: string | undefined,
	spec: SurfaceSpec<Api>,
): Api {
	const top = auth as Partial<Api>;
	// One user type puts the surface on `auth`; several, under the type's name.
	const holder: Partial<Api> | undefined =
		type === undefined || top[spec.key] !== undefined
			? top
			: (auth as Record<string, Partial<Api> | undefined>)[type];
	if (!spec.complete(holder)) {
		throw new TypeError(
			`${spec.name}(): ${type === undefined ? spec.missing : spec.missingOf(type)}`,
		);
	}
	return holder as Api;
}
