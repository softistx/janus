/**
 * Runs every package's `test` script, one after the other and in the order
 * `bun run --filter './packages/*' test` uses (a package after the siblings it
 * needs), and re-runs a package that failed once before the job fails
 * (softistx/nxgt-janus#512: org runner load times the Mongo specs out).
 *
 *   bun scripts/test-retry.ts
 *
 * A package that passes on its retry is reported as a GitHub warning; the exit
 * code is non-zero only for a package that failed twice. The nightly runs it;
 * a pull request's CI does not retry (ci.yml).
 */
import { join } from 'node:path';
import { $ } from 'bun';
import { readNodes } from './affected';
import {
	dependencyOrder,
	failed,
	type Outcome,
	summary,
} from './test-retry-lib';

async function hasTestScript(dir: string): Promise<boolean> {
	const manifest = await Bun.file(join(dir, 'package.json')).json();
	return typeof manifest['scripts']?.['test'] === 'string';
}

async function runTests(dir: string): Promise<boolean> {
	return (await $`bun run test`.cwd(dir).nothrow()).exitCode === 0;
}

const outcomes: Outcome[] = [];
for (const node of dependencyOrder(await readNodes())) {
	if (!(await hasTestScript(node.dir))) continue;
	console.log(`::group::${node.name} test`);
	const first = await runTests(node.dir);
	console.log('::endgroup::');
	if (first) {
		outcomes.push({ name: node.name, first });
		continue;
	}
	console.log(`${node.name}: failed, running it once more`);
	console.log(`::group::${node.name} test (retry)`);
	const retry = await runTests(node.dir);
	console.log('::endgroup::');
	outcomes.push({ name: node.name, first, retry });
}

for (const line of summary(outcomes)) console.log(line);
process.exit(failed(outcomes) ? 1 : 0);
