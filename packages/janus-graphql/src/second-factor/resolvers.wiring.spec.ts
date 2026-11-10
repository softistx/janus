import { describe, expect, it } from 'bun:test';
import { secondFactorResolvers } from './resolvers';

describe('secondFactorResolvers: wiring', () => {
	// A JavaScript caller, or a cast: what the types refuse still has a net.
	const bare = { authenticate: async () => null, cookie: {} } as never;

	it('refuses an auth without a secondFactor surface, naming the call', () => {
		expect(() => secondFactorResolvers({ auth: bare })).toThrow(
			new TypeError(
				'secondFactorResolvers(): auth has no secondFactor surface — pass what janus() answered; with several user types, name the one with `type`',
			),
		);
	});

	it('refuses a user type that carries no secondFactor', () => {
		expect(() => secondFactorResolvers({ auth: bare, type: 'staff' })).toThrow(
			new TypeError(
				'secondFactorResolvers(): auth.staff has no secondFactor — give janus() `secondFactor`, and name a user type that exists',
			),
		);
	});
});
