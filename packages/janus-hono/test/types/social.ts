/**
 * What the compiler refuses, measured: each `@ts-expect-error` below is a
 * plausible mistake, and fails the typecheck the day it compiles.
 */

import { bindJanus, socialRoutes } from '../../src/index';
import { setup as withoutSocial } from '../app';
import { setup as withSocial } from '../social';

const { auth } = withSocial();
const plain = withoutSocial().auth;

// What must keep compiling: the second-factor answer is required; the other
// options are optional.
socialRoutes(auth, {
	onSecondFactor: (c, result) =>
		c.redirect(`/two-factor?c=${result.challenge}`),
});
socialRoutes(auth, {
	type: 'user',
	defaultReturnTo: '/dashboard',
	onSecondFactor: (c) => c.redirect('/two-factor'),
	onRefusal: (c, error, location) =>
		c.redirect(`${location}#${error.code}`, 302),
});
bindJanus({ auth }).socialRoutes({ onSecondFactor: (c) => c.redirect('/2fa') });

// 1. No answer for a user who has a second factor.
// @ts-expect-error — onSecondFactor is required: a callback must have somewhere to send the challenge.
socialRoutes(auth, {});

// 2. An instance no user type configures `social` on.
// @ts-expect-error — an auth with no `social` has nothing for the routes to call.
socialRoutes(plain, { onSecondFactor: (c) => c.redirect('/2fa') });
