/**
 * The optional `socialLinks` slot and its answers. Cases 27–30.
 */

import { createMemoryStores } from '../../../src/auth/port/memory';
import type {
	JanusStores,
	SocialLinkRecord,
	SocialLinkStore,
	TokenKind,
} from '../../../src/auth/port/types';
import { sessions, tokens, users } from './fixtures';

declare const socialLinks: SocialLinkStore;
declare const link: SocialLinkRecord;

// ── 27. A social link store missing a method ───────────────────────────────
// The compiler names the missing method (`deleteUserSocialLinks`); the
// runtime net is `assertStores`.
// @ts-expect-error deleteUserSocialLinks is missing
const partialLinks: SocialLinkStore = {
	insertSocialLink: socialLinks.insertSocialLink,
	findSocialLink: socialLinks.findSocialLink,
	listUserSocialLinks: socialLinks.listUserSocialLinks,
	deleteSocialLink: socialLinks.deleteSocialLink,
};

// ── 28. insertSocialLink answering nothing ─────────────────────────────────
// The loser of a race needs the holder's record to learn it lost; `void`
// would leave it guessing.
const silentInsert: SocialLinkStore = {
	...socialLinks,
	// @ts-expect-error insertSocialLink answers the record the store holds for the pair
	insertSocialLink: async () => {},
};

// ── 29. listUserSocialLinks answering null ─────────────────────────────────
// A user without links has an empty list: one answer fewer to tell from a
// failure.
const nullList: SocialLinkStore = {
	...socialLinks,
	// @ts-expect-error listUserSocialLinks answers a list, empty when there are none
	listUserSocialLinks: async () => null,
};

// ── 30. A social link store in the wrong slot ──────────────────────────────
const swapped: JanusStores = {
	users,
	sessions,
	tokens,
	// @ts-expect-error a token store is not a social link store
	socialLinks: tokens,
};

// ── And the shapes that MUST keep compiling ─────────────────────────────────

// The slot is optional.
const withoutLinks: JanusStores = { users, sessions, tokens };

// The reference store provides it.
const reference: JanusStores = createMemoryStores();

// The new token kind is part of the union.
const kind: TokenKind = 'socialFlow';

// A link whose e-mail the provider did not report.
const noEmail: SocialLinkRecord = { ...link, email: null };

export const checked = {
	refused: [partialLinks, silentInsert, nullList, swapped],
	allowed: [withoutLinks, reference, kind, noEmail],
};
