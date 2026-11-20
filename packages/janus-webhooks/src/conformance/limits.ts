import type { ConformanceRunner } from '@softistx/janus/conformance';
import type { WebhookQueueLimits } from '../queue/limits';
import { webhookQueueLimitCases } from './cases/limits';
import { describeSuite, fromGlobals } from './describe';
import type { WebhookQueueLimitCase, WebhookQueueLimitsHarness } from './types';

/**
 * Runs one limits case against the queues it opens through the harness — one
 * per set of limits it asks for — and closes each, pass or fail.
 */
export async function runWebhookQueueLimitCase(
	limitCase: WebhookQueueLimitCase,
	harness: WebhookQueueLimitsHarness,
): Promise<{ readonly passed: true }> {
	const closing: (() => Promise<void>)[] = [];
	try {
		await limitCase.run(async (limits: WebhookQueueLimits) => {
			const opened = await harness.open(limits);
			const close = opened.close;
			if (close !== undefined) closing.push(async () => close());
			return opened.queue;
		});
		return { passed: true };
	} finally {
		for (const close of closing) await close();
	}
}

/**
 * Describes the limits cases under the adapter's test runner: **for a queue
 * that takes `WebhookQueueLimits`**, beside `describeWebhookQueues`. A queue
 * with no caps of its own does not run it — the port asks for none.
 *
 * ```ts
 * describeWebhookQueueLimits({
 * 	name: 'my queue',
 * 	runner: { describe, it },
 * 	harness: { open: async (limits) => ({ queue: createMyWebhookQueue(db, limits) }) },
 * });
 * ```
 */
export function describeWebhookQueueLimits(options: {
	readonly name: string;
	readonly harness: WebhookQueueLimitsHarness;
	readonly runner?: ConformanceRunner;
	/** Case ids to skip, each with the reason — reported, never silent. */
	readonly skip?: Readonly<Record<string, string>>;
}): void {
	describeSuite({
		title: `${options.name} — @softistx/janus-webhooks queue limits conformance`,
		cases: webhookQueueLimitCases,
		run: (limitCase) => runWebhookQueueLimitCase(limitCase, options.harness),
		runner: options.runner ?? fromGlobals('describeWebhookQueueLimits'),
		skip: options.skip ?? {},
		faults: undefined,
	});
}
