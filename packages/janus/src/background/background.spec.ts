import { describe, expect, it } from 'bun:test';
import { background } from './background';

const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe('background', () => {
	it('runs a task on a later microtask, not inside run', async () => {
		const jobs = background();
		let ran = false;

		jobs.run('mail', async () => {
			ran = true;
		});

		expect(ran).toBe(false);
		await jobs.settled();
		expect(ran).toBe(true);
	});

	it('logs a rejection and never throws', async () => {
		const lines: string[] = [];
		const jobs = background((line) => lines.push(line));

		jobs.run('mail', async () => {
			throw new Error('smtp down');
		});

		await expect(jobs.settled()).resolves.toBeUndefined();
		expect(lines).toEqual(['mail failed in the background: Error: smtp down']);
	});

	it('swallows a log that throws', async () => {
		const jobs = background(() => {
			throw new Error('log down');
		});

		jobs.run('mail', async () => {
			throw new Error('smtp down');
		});

		await expect(jobs.settled()).resolves.toBeUndefined();
	});

	it('catches an error the task throws synchronously', async () => {
		const lines: string[] = [];
		const jobs = background((line) => lines.push(line));

		expect(() =>
			jobs.run('mail', () => {
				throw new Error('boom');
			}),
		).not.toThrow();
		await jobs.settled();

		expect(lines).toEqual(['mail failed in the background: Error: boom']);
	});

	it('waits for tasks started by a task while settled() waits', async () => {
		const jobs = background();
		const order: string[] = [];

		jobs.run('outer', async () => {
			await tick();
			jobs.run('inner', async () => {
				await tick();
				order.push('inner');
			});
			order.push('outer');
		});
		await jobs.settled();

		expect(order).toEqual(['outer', 'inner']);
	});

	it('resolves at once when nothing runs', async () => {
		await expect(background().settled()).resolves.toBeUndefined();
	});

	it('reports to the log it was given, console.error by default', async () => {
		const original = console.error;
		const seen: unknown[] = [];
		console.error = (line: unknown) => {
			seen.push(line);
		};
		try {
			const jobs = background();
			jobs.run('mail', async () => {
				throw new Error('x');
			});
			await jobs.settled();
		} finally {
			console.error = original;
		}

		expect(seen).toEqual(['mail failed in the background: Error: x']);
	});
});
