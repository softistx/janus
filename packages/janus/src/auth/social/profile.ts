/** The provider's profile claims, checked: data for the application, never a trust signal. */

import { isStorable } from '../../stores/storable';
import type { SocialIdentity } from '../config';
import type { SocialProfileClaims } from '../types/social-profile';

/** The longest `picture` URL the core passes on; a longer one is dropped. */
export const PICTURE_URL_MAX = 2048;

/** The longest `name` the core passes on; a longer one is dropped. */
export const PROFILE_NAME_MAX = 256;

/** `picture` when it is an absolute `https:` URL of at most `PICTURE_URL_MAX` characters. */
function checkedPicture(picture: unknown): string | undefined {
	if (
		typeof picture !== 'string' ||
		picture.length === 0 ||
		picture.length > PICTURE_URL_MAX ||
		!isStorable(picture)
	) {
		return undefined;
	}
	try {
		const url = new URL(picture);
		return url.protocol === 'https:' &&
			url.hostname !== '' &&
			url.username === '' &&
			url.password === ''
			? picture
			: undefined;
	} catch {
		return undefined;
	}
}

/** `name` when it is a non-blank string of at most `PROFILE_NAME_MAX` characters. */
function checkedName(name: unknown): string | undefined {
	if (
		typeof name !== 'string' ||
		name.trim() === '' ||
		name.length > PROFILE_NAME_MAX ||
		!isStorable(name)
	) {
		return undefined;
	}
	return name;
}

/**
 * What the provider reported about the person, kept only when it is safe to
 * hand on: a claim that fails its check is left out, never an error. The core
 * fetches and stores nothing from it.
 */
export function profileOf(identity: SocialIdentity): SocialProfileClaims {
	const name = checkedName(identity.name);
	const picture = checkedPicture(identity.picture);
	return Object.freeze({
		...(name === undefined ? {} : { name }),
		...(picture === undefined ? {} : { picture }),
	});
}
