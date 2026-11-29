/** Resolves a user type's `social` block: the providers, the resolver, `signUp`, `unverifiedHolder` and the freshness link demands. */

import { parseDuration } from '../../time/duration';
import { checkFederatedAmr, checkSatisfies } from '../social/federated-amr';
import type { ResolvedSocial } from './resolved-config';
import type { SocialConfig, SocialProvider } from './social-config';

/** A provider's name: what a URL, a link record and an event carry. */
export const PROVIDER_NAME = /^[a-z][a-z0-9-]{0,31}$/;

/**
 * `null` without `social`. `at` names the type in a refusal; `login` and
 * `email` are the type's login and e-mail fields (`login` is `null` without a
 * password), since a sign-up needs the e-mail to be the login.
 */
export function resolveSocial(
	social: SocialConfig | undefined,
	type: { readonly login: string | null; readonly email: string },
	at: string,
): ResolvedSocial | null {
	if (social === undefined) return null;
	if (typeof social !== 'object' || social === null) {
		throw new TypeError(`${at}: social must be an object`);
	}
	const resolveProvider = social.resolveProvider ?? null;
	if (resolveProvider !== null && typeof resolveProvider !== 'function') {
		throw new TypeError(
			`${at}: social.resolveProvider must be a function that takes the provider's name and answers the provider, or null`,
		);
	}
	const entries = Object.entries(social.providers ?? {});
	if (entries.length === 0 && resolveProvider === null) {
		throw new TypeError(
			`${at}: social.providers must name at least one provider, or social.resolveProvider must be given`,
		);
	}
	const providers = new Map<string, SocialProvider>();
	for (const [name, provider] of entries) {
		if (!PROVIDER_NAME.test(name)) {
			throw new TypeError(
				`${at}: social.providers: "${name}" must be lowercase letters, digits and "-", starting with a letter, at most 32 characters`,
			);
		}
		if (!isSocialProvider(provider)) {
			throw new TypeError(
				`${at}: social.providers.${name} must be a provider — an object with authorizationUrl and exchange, such as google() from @softistx/janus-social`,
			);
		}
		checkFederatedAmr(provider.federatedAmr, `${at}: social.providers.${name}`);
		checkSatisfies(
			provider.satisfiesSecondFactor,
			`${at}: social.providers.${name}`,
		);
		providers.set(name, provider);
	}

	const signUp = social.signUp ?? false;
	if (signUp !== false && typeof signUp !== 'function') {
		throw new TypeError(
			`${at}: social.signUp must be a function that takes the profile and answers the new user's fields, or false`,
		);
	}
	if (signUp !== false && type.login !== null && type.login !== type.email) {
		throw new TypeError(
			`${at}: social.signUp needs a type whose login is its e-mail — password.login is "${type.login}", not "${type.email}"`,
		);
	}

	const unverifiedHolder = social.unverifiedHolder ?? 'refuse';
	if (
		unverifiedHolder !== 'refuse' &&
		unverifiedHolder !== 'replace' &&
		typeof unverifiedHolder !== 'function'
	) {
		throw new TypeError(
			`${at}: social.unverifiedHolder must be 'refuse', 'replace' or a function that takes the holder and the profile and answers one of them`,
		);
	}

	return {
		providers,
		resolveProvider,
		signUp,
		unverifiedHolder,
		freshWithinMs: parseDuration(
			social.freshWithin ?? '10m',
			`${at}: social.freshWithin`,
		),
	};
}

/** Whether `value` has the two calls of a provider: what a configured one and a resolved one must have. */
export function isSocialProvider(value: unknown): value is SocialProvider {
	const provider = value as Partial<SocialProvider> | null | undefined;
	return (
		typeof provider?.authorizationUrl === 'function' &&
		typeof provider.exchange === 'function'
	);
}
