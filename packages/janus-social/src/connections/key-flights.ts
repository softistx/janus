/**
 * Single flight and a short cooldown for the key set requests, which
 * oauth4webapi does not share between concurrent verifications.
 */

import type { Clock } from '@softistx/janus';
import type { SocialFetch } from '../options';
import { FAILURE_COOLDOWN_MS } from './issuer-cache';

interface Flight {
	readonly pending: Promise<Response>;
	failure?: { readonly error: unknown; readonly at: number };
}

/**
 * Wraps a `fetch` so that concurrent requests for one URL make one request
 * (each caller gets a clone of the answer: the first caller's method, headers
 * and signal decide it, so use it for GETs only), and a request that failed
 * makes the next ones within 30 s fail the same way without a call. State is
 * per URL and shared by every wrapped `fetch`; a failed entry is dropped when
 * the next call finds it 30 s old.
 */
export function keyFlights(clock: Clock): (base: SocialFetch) => SocialFetch {
	const flights = new Map<string, Flight>();
	return (base) => async (input, init) => {
		const url = String(
			input instanceof Request
				? input.url
				: input instanceof URL
					? input.href
					: input,
		);
		const at = clock.now().getTime();
		for (const [key, flight] of flights) {
			if (
				flight.failure !== undefined &&
				at - flight.failure.at >= FAILURE_COOLDOWN_MS
			) {
				flights.delete(key);
			}
		}
		let flight = flights.get(url);
		if (flight?.failure !== undefined) throw flight.failure.error;
		if (flight === undefined) {
			const made: Flight = {
				pending: Promise.resolve().then(() => base(input, init)),
			};
			flight = made;
			flights.set(url, made);
			made.pending.then(
				() => {
					if (flights.get(url) === made) flights.delete(url);
				},
				(error: unknown) => {
					made.failure = { error, at: clock.now().getTime() };
				},
			);
		}
		return (await flight.pending).clone();
	};
}
