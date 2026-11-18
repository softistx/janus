import { describe, expect, it } from 'bun:test';
import type { UserEvent } from '@softistx/janus';
import { connectRedis } from '@softistx/redis';
import { redisPerFile } from '../test/case';
import { createRedisWebhookQueue } from './queue';
import { at, eventOf, settled, T0 } from './queue.fixtures';

// What the adapter writes: its keys, their prefix, an insert all or none,
// and a failure remembered as it was written.

const served = redisPerFile();
const { withCase } = served;

describe('createRedisWebhookQueue(), beyond the port suite', () => {
	it('keeps a delivery as a hash, due in its endpoint’s sorted set, its endpoint in the set of endpoints', () =>
		withCase(async ({ redis, prefix }) => {
			const queue = createRedisWebhookQueue(redis, { prefix });
			const event = eventOf();
			await queue.insertDeliveries(event, ['crm'], at(0));
			const id = `${event.id}:user.created:crm`;
			const send = (command: string, args: string[]) =>
				redis.client.send(command, args);

			expect(await send('HGETALL', [`${prefix}delivery:${id}`])).toEqual({
				eventId: event.id,
				type: 'user.created',
				occurredAt: String(T0 - 1_234),
				userId: event.userId,
				userType: 'user',
				endpoint: 'crm',
				attempts: '0',
				lease: '',
			});
			expect(await send('ZSCORE', [`${prefix}due:crm`, id]).then(Number)).toBe(
				T0,
			);
			expect(await send('SMEMBERS', [`${prefix}endpoints`])).toEqual(['crm']);

			const [claimed] = await queue.claimDeliveries(
				['crm'],
				at(0),
				at(30_000),
				1,
			);
			if (claimed === undefined) throw new Error('nothing claimed');
			expect(await send('ZSCORE', [`${prefix}due:crm`, id]).then(Number)).toBe(
				T0 + 30_000,
			);

			await queue.deleteDelivery(claimed.id, claimed.lease);
			expect(await send('KEYS', [`${prefix}*`])).toEqual([]);
		}));

	it('keeps the provider of a social event in its hash, and none for another event', () =>
		withCase(async ({ redis, prefix }) => {
			const queue = createRedisWebhookQueue(redis, { prefix });
			const linked: UserEvent = {
				...eventOf(),
				type: 'user.socialLinked',
				provider: 'google',
			};
			await queue.insertDeliveries(linked, ['crm'], at(0));
			const stored = await redis.client.send('HGET', [
				`${prefix}delivery:${linked.id}:user.socialLinked:crm`,
				'provider',
			]);
			expect(stored).toBe('google');

			const [claimed] = await queue.claimDeliveries(
				['crm'],
				at(0),
				at(30_000),
				1,
			);
			expect(claimed?.event).toEqual(linked);
		}));

	it('keeps the data of an event of any type as JSON in its hash, with no user fields', () =>
		withCase(async ({ redis, prefix }) => {
			const queue = createRedisWebhookQueue(redis, { prefix });
			const generic = {
				id: 'evt_1',
				type: 'order.created',
				occurredAt: at(-1_234),
				data: { orderId: 'o_1', lines: [{ sku: 'a', qty: 2 }] },
			};
			await queue.insertDeliveries(generic, ['tenant-1'], at(0));

			expect(
				await redis.client.send('HGETALL', [
					`${prefix}delivery:evt_1:order.created:tenant-1`,
				]),
			).toEqual({
				eventId: 'evt_1',
				type: 'order.created',
				occurredAt: String(T0 - 1_234),
				endpoint: 'tenant-1',
				attempts: '0',
				lease: '',
				data: JSON.stringify(generic.data),
			});
			const [claimed] = await queue.claimDeliveries(
				['tenant-1'],
				at(0),
				at(30_000),
				1,
			);
			expect(claimed?.event).toEqual(generic);
		}));

	it('refuses, before any I/O, a generic event whose data is not a JSON object', () =>
		withCase(async ({ redis, prefix }) => {
			const queue = createRedisWebhookQueue(redis, { prefix });
			const base = { id: 'evt_1', type: 'order.created', occurredAt: at(0) };
			for (const data of [undefined, [1], 'text', { n: 1n }]) {
				const result = await settled(
					queue.insertDeliveries({ ...base, data } as never, ['t'], at(0)),
				);
				const error = 'error' in result ? result.error : undefined;
				expect((error as Error).message).toContain(
					'event.data is a JSON object',
				);
			}
			expect(await redis.client.send('KEYS', [`${prefix}*`])).toEqual([]);
		}));

	it('claims every endpoint with an empty list of known ones: what endpoints(event) relies on', () =>
		withCase(async ({ redis, prefix }) => {
			const queue = createRedisWebhookQueue(redis, { prefix });
			await queue.insertDeliveries(eventOf(), ['a', 'b'], at(0));
			const claimed = await queue.claimOrphanedDeliveries(
				[],
				at(0),
				at(30_000),
				10,
			);
			expect(claimed.map((one) => one.endpoint).sort()).toEqual(['a', 'b']);
		}));

	it('writes under janus:webhooks: when no prefix is given', async () => {
		// The default user may write anywhere: the keys it leaves are removed.
		const redis = await connectRedis(
			`redis://${served.server.host}:${served.server.port}`,
		);
		try {
			const queue = createRedisWebhookQueue(redis);
			const event = eventOf();
			await queue.insertDeliveries(event, ['crm'], at(0));
			const keys = (await redis.client.send('KEYS', [
				'janus:webhooks:*',
			])) as string[];
			await redis.client.send('DEL', keys);
			expect(keys.sort()).toEqual([
				`janus:webhooks:delivery:${event.id}:user.created:crm`,
				'janus:webhooks:due:crm',
				'janus:webhooks:endpoints',
			]);
		} finally {
			await redis.close();
		}
	});

	it('leaves nothing of an insert a key of the wrong type refused half-way', () =>
		withCase(async ({ redis, prefix }) => {
			const queue = createRedisWebhookQueue(redis, { prefix });
			await redis.client.send('SET', [`${prefix}due:b`, 'not a sorted set']);

			const outcome = await settled(
				queue.insertDeliveries(eventOf(), ['a', 'b'], at(0)),
			);
			expect(outcome).toMatchObject({
				error: { name: 'StoreFailure', operation: 'insertDeliveries' },
			});
			expect(await redis.client.send('KEYS', [`${prefix}*`])).toEqual([
				`${prefix}due:b`,
			]);
		}));

	it('remembers a failure with neither a status nor an error as it was written', () =>
		withCase(async ({ redis, prefix }) => {
			const queue = createRedisWebhookQueue(redis, { prefix });
			await queue.insertDeliveries(eventOf(), ['crm'], at(0));
			const [claimed] = await queue.claimDeliveries(['crm'], at(0), at(1), 1);
			if (claimed === undefined) throw new Error('nothing claimed');
			const nothing = { status: null, error: null };
			await queue.scheduleRetry(claimed.id, claimed.lease, at(0), nothing);

			const [retried] = await queue.claimDeliveries(['crm'], at(0), at(1), 1);
			expect(retried?.failed).toEqual(nothing);
		}));
});
