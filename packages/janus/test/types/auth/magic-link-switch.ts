/**
 * The switch that turns sign-in links off: `magicLink` is an object with a
 * boolean `enabled`, and the refusal it raises has one code; and which codes
 * and links stay live, `'latest'` or `'all'`. Cases 176–179, 244 and 245 of
 * the two hundred and fifty-seven — see `fixtures.ts`. The shapes that must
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
		// @ts-expect-error magicLink is an object, not a boolean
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

	// ── 244. signInCode.live misspelt ─────────────────────────────────────
	janus({
		user,
		store,
		hasher,
		// @ts-expect-error `live` is 'latest' or 'all'
		signInCode: { live: 'every' },
	});

	// ── 245. magicLink.live as a boolean ──────────────────────────────────
	janus({
		user,
		store,
		hasher,
		// @ts-expect-error `live` says which links stay, it is no switch
		magicLink: { live: true },
	});
}

/** Shapes that must keep compiling. */
function allowedSwitch(flag: boolean) {
	janus({ user, store, hasher, magicLink: {} });
	janus({ user, store, hasher, magicLink: { enabled: true } });
	janus({ user, store, hasher, magicLink: { live: 'all' } });
	janus({ user, store, hasher, signInCode: {} });
	janus({ user, store, hasher, signInCode: { live: 'latest' } });
	janus({ user, store, hasher, magicLink: { live: 'all' } });
	janus({ user, store, hasher, signInCode: {} });
	janus({ user, store, hasher, signInCode: { live: 'latest' } });
	const auth = janus({ user, store, hasher, magicLink: { enabled: flag } });
	const enabled: boolean = auth.magicLink.enabled;
	const code: 'MAGIC_LINK_DISABLED' = new MagicLinkDisabledError('x').code;
	void enabled;
	void code;
}

export const checked = { magicLinkSwitch, allowedSwitch };
