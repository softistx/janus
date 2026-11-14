/** Where a failure is reported; `console.error` by default. */
export type BackgroundLog = (line: string) => void;

/** What `background()` returns. */
export type Background = {
	/**
	 * Starts `task` on a later microtask and returns at once. A failure, thrown
	 * or rejected, is logged as `${name} failed in the background: ${error}` and
	 * never reaches the caller.
	 */
	run(name: string, task: () => unknown): void;
	/**
	 * Resolves once no task is running, including the tasks started while it
	 * waits. A spec awaits it before reading what the tasks wrote.
	 */
	settled(): Promise<void>;
};

/**
 * A fire-and-forget runner for work that must not delay a response, such as
 * the mail of a flow that answers the same whether the account exists or not.
 */
export function background(
	log: BackgroundLog = (line) => console.error(line),
): Background {
	const running = new Set<Promise<void>>();

	return {
		run(name, task) {
			const job: Promise<void> = Promise.resolve()
				.then(task)
				.then(
					() => undefined,
					(error: unknown) => {
						try {
							log(`${name} failed in the background: ${error}`);
						} catch {
							// A log that throws must not become an unhandled rejection.
						}
					},
				)
				.finally(() => running.delete(job));
			running.add(job);
		},
		async settled() {
			while (running.size > 0) await Promise.all([...running]);
		},
	};
}
