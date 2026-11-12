/**
 * The switch that turns sign-in links off: `magicLink` is an object with a
 * boolean `enabled`, and the refusal it raises has one code. Cases 176–179 of
 * the one hundred and eighty-three — see `fixtures.ts`. The shapes that must
 * keep compiling are at the end of this file.
 */

import { z } from 'zod';
import { janus, MagicLinkDisabledError } from '../../../src/index';
import { hasher, store } from './fixtures';

const user = z.object({ email: z.email() });

async function magicLinkSwitch() {
	// ── 176. magicLink given as a boolean instead of an object ────────────
	janus({
		user,
		store,
		hasher,
		// @ts-expect-error magicLink is { enabled }, not a boolean
		magicLink: false,
	});

	// ── 177. A misspelt option ────────────────────────────────────────────
	janus({
		user,
		store,
		hasher,
		// @ts-expect-error the option is `enabled`
		magicLink: { enable: false },
	});

	// ── 178. enabled as a string ──────────────────────────────────────────
	janus({
		user,
		store,
		hasher,
		// @ts-expect-error "false" is a truthy string: enabled is a boolean
		magicLink: { enabled: 'false' },
	});

	// ── 179. The disabled refusal's code is the one code ──────────────────
	const error = new MagicLinkDisabledError('refused');
	// @ts-expect-error a disabled switch is never a throttle
	const code: 'MAIL_THROTTLED' = error.code;
	void code;
}

/** Shapes that must keep compiling. */
function allowedSwitch(flag: boolean) {
	janus({ user, store, hasher, magicLink: {} });
	janus({ user, store, hasher, magicLink: { enabled: true } });
	const auth = janus({ user, store, hasher, magicLink: { enabled: flag } });
	const enabled: boolean = auth.magicLink.enabled;
	const code: 'MAGIC_LINK_DISABLED' = new MagicLinkDisabledError('x').code;
	void enabled;
	void code;
}

export const checked = { magicLinkSwitch, allowedSwitch };
