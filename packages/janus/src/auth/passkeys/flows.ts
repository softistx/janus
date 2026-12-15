import type { At } from '../at';
import type { ResolvedType } from '../config';
import type { AnyUser, Context } from '../context';
import type { PasskeyFirstFactorApi, PasskeysApi } from '../types';
import { listPasskeys, removePasskey, renamePasskey } from './manage';
import { registerPasskey } from './register';
import { registrationOptions } from './registration-options';
import { signInWithPasskey } from './sign-in';
import { signInOptions } from './sign-in-options';

/**
 * The passkeys of one user type: the flows its API answers. Each step is a
 * module of its own — `./registration-options`, `./register`, `./manage`, and for a first
 * factor `./sign-in-options` and `./sign-in`.
 * Built for every type; each call refuses with a `TypeError` when `janus()`
 * was given no `passkeys`.
 */
export function passkeyFlows(
	context: Context,
	type: ResolvedType,
	at: At,
): (PasskeysApi<AnyUser> & PasskeyFirstFactorApi<AnyUser>)['passkeys'] {
	return {
		registrationOptions: (user) =>
			registrationOptions(
				context,
				type,
				user,
				at('passkeys.registrationOptions'),
			),
		register: (current, input) =>
			registerPasskey(context, type, current, input, at('passkeys.register')),
		list: (user) => listPasskeys(context, type, user, at('passkeys.list')),
		rename: (user, credentialId, name) =>
			renamePasskey(
				context,
				type,
				user,
				credentialId,
				name,
				at('passkeys.rename'),
			),
		remove: (current, credentialId) =>
			removePasskey(
				context,
				type,
				current,
				credentialId,
				at('passkeys.remove'),
			),
		signInOptions: (given) =>
			signInOptions(context, given, at('passkeys.signInOptions')),
		signIn: (challenge, response, options) =>
			signInWithPasskey(
				context,
				type,
				{ challenge, response, options },
				at('passkeys.signIn'),
			),
	};
}
