import { randomUUID } from 'node:crypto';
import {
	type CheckedWebhookQueueLimits,
	type Failure,
	readWebhookQueueLimits,
	type SendableEvent,
	type WebhookQueue,
	type WebhookQueueLimits,
} from '@softistx/janus-webhooks';
import type { RedisConnection } from '@softistx/redis';
import { CLAIM_DELIVERIES, CLAIM_ORPHANED_DELIVERIES } from './claim-scripts';
import { type Evaluate, scriptsOver } from './evaluate';
import {
	limitOf,
	type Method,
	stampOf,
	statusOf,
	toDeliveries,
	toHeld,
	toInserted,
} from './replies';
import {
	DELETE_DELIVERY,
	EXTEND_LEASE,
	INSERT_DELIVERIES,
	SCHEDULE_RETRY,
} from './scripts';

/**
 * What the queue takes besides the connection: its prefix, and the caps of
 * `WebhookQueueLimits` — `maxInFlight`, `maxPending`, `groupOf`,
 * `onRefused` — which **every process sharing the queue passes alike**.
 */
export interface RedisWebhookQueueOptions extends WebhookQueueLimits {
	/**
	 * What every key starts with — `janus:webhooks:` unless you say
	 * otherwise. Every process that shares deliveries passes the same one;
	 * two applications sharing one Redis each take their own.
	 */
	readonly prefix?: string;
}

/**
 * The durable queue of `@softistx/janus-webhooks`, over one Redis, on
 * `@softistx/redis`'s connection: deliveries wait in Redis, so a retry waiting
 * when a process stops is sent by the next one.
 *
 * ```ts
 * const redis = await connectRedis(process.env.REDIS_URL);
 * const listener = webhooks({ endpoints, queue: createRedisWebhookQueue(redis) });
 * ```
 *
 * **Every method is one Lua script**, atomic as the port asks: two claims
 * running at once — in one process or in twenty — never answer one
 * delivery. Every time is the caller's, never Redis's clock.
 *
 * It creates nothing and needs no schema: the keys are made by the first
 * insert, and a delivery's keys go with its delete.
 */
export function createRedisWebhookQueue(
	redis: RedisConnection,
	options: RedisWebhookQueueOptions = {},
): WebhookQueue {
	const caps = readWebhookQueueLimits(options, 'createRedisWebhookQueue');
	const maxInFlight = String(caps.maxInFlight ?? 0);
	const run = runner(
		scriptsOver(redis.client),
		options.prefix ?? 'janus:webhooks:',
	);

	return {
		capsInFlight: caps.maxInFlight !== null,

		async insertDeliveries(event, endpoints, dueAt) {
			const { inserted, refused } = await run(
				'insertDeliveries',
				INSERT_DELIVERIES,
				insertArgsOf(event, endpoints, dueAt, caps),
				toInserted,
			);
			if (refused.length > 0) await caps.refuse(event, refused);
			return inserted;
		},

		// A lease per claim, minted here: every write after it names it.
		claimDeliveries: (endpoints, now, leaseUntil, limit) =>
			run(
				'claimDeliveries',
				CLAIM_DELIVERIES,
				(operation) => [
					stampOf(now, operation, 'now'),
					...claimArgsOf(leaseUntil, limit, operation),
					maxInFlight,
					...endpoints,
				],
				toDeliveries,
			),

		claimOrphanedDeliveries: (known, dueBefore, leaseUntil, limit) =>
			run(
				'claimOrphanedDeliveries',
				CLAIM_ORPHANED_DELIVERIES,
				(operation) => [
					stampOf(dueBefore, operation, 'dueBefore'),
					...claimArgsOf(leaseUntil, limit, operation),
					maxInFlight,
					...known,
				],
				toDeliveries,
			),

		extendLease: (id, lease, until) =>
			run(
				'extendLease',
				EXTEND_LEASE,
				(operation) => [id, lease, stampOf(until, operation, 'until')],
				toHeld,
			),

		scheduleRetry: (id, lease, dueAt, failed) =>
			run(
				'scheduleRetry',
				SCHEDULE_RETRY,
				retryArgsOf(id, lease, dueAt, failed),
				toHeld,
			),

		deleteDelivery: (id, lease) =>
			run('deleteDelivery', DELETE_DELIVERY, () => [id, lease], toHeld),
	};
}

/**
 * Runs `operation`'s script over the arguments `argsOf` builds — which
 * refuses, before any I/O, what the script would store and no claim could
 * read back — and decodes its reply.
 */
type Run = <T>(
	operation: Method,
	script: string,
	argsOf: (operation: Method) => readonly string[],
	decode: (reply: unknown, operation: Method) => T,
) => Promise<T>;

/** A runner whose every script gets `prefix` as its first argument. */
function runner(evaluate: Evaluate, prefix: string): Run {
	return async (operation, script, argsOf, decode) => {
		const args = argsOf(operation);
		return decode(
			await evaluate(operation, script, [prefix, ...args]),
			operation,
		);
	};
}

/**
 * An event's fields — a user event's five and its provider (`''` when it has
 * none), or a generic event's id, type, date and its `data` as JSON — when
 * its deliveries fall due, the cap on what waits (`0` for none), then each
 * endpoint followed by its group (`''` without a `groupOf`).
 */
function insertArgsOf(
	event: SendableEvent,
	endpoints: readonly string[],
	dueAt: Date,
	caps: CheckedWebhookQueueLimits,
): (operation: Method) => readonly string[] {
	return (operation) => [
		event.id,
		event.type,
		stampOf(event.occurredAt, operation, 'event.occurredAt'),
		'data' in event ? '' : event.userId,
		'data' in event ? '' : event.userType,
		'data' in event ? '' : (event.provider ?? ''),
		'data' in event ? dataOf(event.data, operation) : '',
		stampOf(dueAt, operation, 'dueAt'),
		String(caps.maxPending ?? 0),
		// Once each: an endpoint named twice is not refused twice.
		...[...new Set(endpoints)].flatMap((endpoint) => [
			endpoint,
			caps.groupOf(endpoint) ?? '',
		]),
	];
}

/**
 * A generic event's `data` as the JSON it is stored as — or a `TypeError`,
 * before any I/O, for what no claim could read back.
 */
function dataOf(data: unknown, operation: Method): string {
	let json: string | undefined;
	try {
		json = JSON.stringify(data);
	} catch {
		json = undefined;
	}
	if (json === undefined || !json.startsWith('{')) {
		throw new TypeError(
			`webhookQueue.${operation}: event.data is a JSON object`,
		);
	}
	return json;
}

/**
 * What both claims take after the instant they claim as of: the lease's
 * end, the limit, and the lease itself, minted here.
 */
function claimArgsOf(
	leaseUntil: Date,
	limit: number,
	operation: Method,
): readonly string[] {
	return [
		stampOf(leaseUntil, operation, 'leaseUntil'),
		limitOf(limit, operation),
		randomUUID(),
	];
}

/** The delivery and its lease, when it falls due again, and what failed. */
function retryArgsOf(
	id: string,
	lease: string,
	dueAt: Date,
	failed: Failure,
): (operation: Method) => readonly string[] {
	return (operation) => [
		id,
		lease,
		stampOf(dueAt, operation, 'dueAt'),
		statusOf(failed.status, operation),
		failed.error ?? '',
	];
}
