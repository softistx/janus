/** Helpers the step-up completion specs share. */

import { adaGoogle, callbackOf, type social } from '../../../test/social';

export type Harness = ReturnType<typeof social>;
export type StepUp = NonNullable<
	Parameters<Harness['auth']['social']['start']>[0]['stepUp']
>;

/** Starts a flow asking `stepUp`, has the provider answer `evidence`, and completes it. */
export async function through(
	harness: Harness,
	stepUp: StepUp | undefined,
	evidence: { acr?: string; authTime?: Date },
	options: { returnTo?: string } = {},
) {
	const start = await harness.auth.social.start({
		provider: 'google',
		...(stepUp === undefined ? {} : { stepUp }),
		...options,
	});
	harness.google.answer('c1', { ...adaGoogle, ...evidence });
	return harness.auth.social.complete({
		callback: callbackOf(start, 'c1'),
		flow: start.flow,
	});
}

export const ago = (harness: Harness, seconds: number) =>
	new Date(harness.clock.now().getTime() - seconds * 1000);
