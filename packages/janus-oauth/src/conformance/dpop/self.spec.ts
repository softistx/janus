import { describe, expect, it } from 'bun:test';
import { createMemoryDPoPReplayCache } from '../../dpop/replay';
import {
	allDPoPReplayCases,
	describeDPoPReplayCaches,
	runDPoPReplayCase,
} from './describe';
import { referenceDPoPReplayHarness } from './reference';

describeDPoPReplayCaches({
	name: 'the reference replay cache',
	harness: referenceDPoPReplayHarness(),
	runner: { describe, it },
});

const caseOf = (id: string) => {
	const found = allDPoPReplayCases.find((one) => one.id === id);
	if (found === undefined) throw new Error(`no ${id} case`);
	return found;
};

describe('the replay suite itself', () => {
	it('fails a cache that never remembers', async () => {
		await expect(
			runDPoPReplayCase(caseOf('replay.firstUse'), {
				open: async () => ({
					cache: { spend: async () => true },
					now: () => new Date(0),
					advance: async () => {},
				}),
			}),
		).rejects.toThrow('second spend');
	});

	it('fails a cache that never lets a key lapse', async () => {
		await expect(
			runDPoPReplayCase(caseOf('replay.lapsed'), {
				open: async () => {
					const seen = new Set<string>();
					return {
						cache: {
							spend: async (key) => !seen.has(key) && !!seen.add(key),
						},
						now: () => new Date(0),
						advance: async () => {},
					};
				},
			}),
		).rejects.toThrow('after the expiry');
	});

	it('reports the outage case as skipped without faults', async () => {
		const outcome = await runDPoPReplayCase(caseOf('outage.spend'), {
			open: async () => ({
				cache: createMemoryDPoPReplayCache(),
				now: () => new Date(),
				advance: async () => {},
			}),
		});
		expect('skipped' in outcome).toBe(true);
	});
});
