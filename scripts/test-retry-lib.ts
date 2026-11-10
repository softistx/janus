/**
 * The pure parts of `scripts/test-retry.ts`: the order packages run in, and
 * what a night's results mean.
 */
import type { Node } from './affected';

/** How one package's tests ended: the first run, and the re-run if there was one. */
export interface Outcome {
	readonly name: string;
	readonly first: boolean;
	readonly retry?: boolean;
}

/**
 * The packages with the siblings they need first, as `bun run --filter` runs
 * them; ties keep the order given (the sorted directory order of `readNodes`).
 */
export function dependencyOrder(nodes: readonly Node[]): Node[] {
	const names = new Set(nodes.map((node) => node.name));
	const done = new Set<string>();
	const ordered: Node[] = [];
	const visit = (node: Node, path: readonly string[]) => {
		if (done.has(node.name) || path.includes(node.name)) return;
		for (const need of node.needs) {
			const dep = names.has(need)
				? nodes.find((other) => other.name === need)
				: undefined;
			if (dep !== undefined) visit(dep, [...path, node.name]);
		}
		done.add(node.name);
		ordered.push(node);
	};
	for (const node of nodes) visit(node, []);
	return ordered;
}

export type Verdict = 'passed' | 'passed on retry' | 'failed twice';

export function verdict(outcome: Outcome): Verdict {
	if (outcome.first) return 'passed';
	return outcome.retry === true ? 'passed on retry' : 'failed twice';
}

/** Whether the job fails: only a package that failed twice does. */
export function failed(outcomes: readonly Outcome[]): boolean {
	return outcomes.some((outcome) => verdict(outcome) === 'failed twice');
}

/** The summary lines, and a GitHub `::warning::` for each package that needed its retry. */
export function summary(outcomes: readonly Outcome[]): string[] {
	const lines: string[] = [];
	for (const outcome of outcomes) {
		const result = verdict(outcome);
		if (result === 'passed') continue;
		lines.push(`${outcome.name}: ${result}`);
		if (result === 'passed on retry') {
			lines.push(
				`::warning title=Flaky tests::${outcome.name} passed only on its retry (#512)`,
			);
		}
	}
	if (lines.length === 0) {
		lines.push(`All ${outcomes.length} packages passed on the first run.`);
	}
	return lines;
}
