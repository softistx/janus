import { afterEach, describe, expect, it } from 'bun:test';
import { setup, users } from '../test/harness';
import { connect, listen, stream } from '../test/socket';
import { deviceOf, sendDevice } from './device';

const stops: (() => Promise<void> | void)[] = [];

afterEach(async () => {
	for (const stop of stops.splice(0).reverse()) await stop();
});

const typeDefs = /* GraphQL */ `
	type Query {
		open: String
	}
	type Subscription {
		ticks: Int
	}
`;

describe('deviceOf() and sendDevice() over graphql-ws', () => {
	it('refuse clearly: a graphql-ws context has no request, and nothing is sent', async () => {
		const seen: string[] = [];
		const resolvers = {
			// biome-ignore lint/style/useNamingConvention: a resolver map's keys are the schema's type names.
			Subscription: {
				ticks: {
					subscribe: async function* (
						_: unknown,
						__: unknown,
						ctx: { request: Request },
					) {
						try {
							deviceOf(ctx.request);
						} catch (error) {
							seen.push((error as Error).message);
						}
						try {
							sendDevice(ctx.request, 'd1.fresh');
						} catch (error) {
							seen.push((error as Error).message);
						}
						yield { ticks: 1 };
					},
				},
			},
		};
		const context = setup();
		const { ada } = await users(context);
		const listening = await listen(context, typeDefs, resolvers);
		stops.push(listening.close);
		const { client } = connect(listening.url, {
			headers: {
				cookie: `${context.auth.cookie.name}=${ada.token}; janus-device=d1.old`,
			},
		});
		stops.push(() => client.dispose());

		const streamed = await stream(client, 'subscription { ticks }');

		expect(streamed.failure).toBeUndefined();
		expect(streamed.events).toEqual([{ data: { ticks: 1 } }]);
		expect(seen).toHaveLength(2);
		expect(seen[0]).toStartWith(
			'deviceOf(): the GraphQL context has no request',
		);
		expect(seen[1]).toStartWith(
			'sendDevice(): the GraphQL context has no request',
		);
	});
});
