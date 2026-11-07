/** Runs `maizzle build` for the two sets, the neutral one and the brandable one; exits on a failure. */
import { $ } from 'bun';

/** The neutral set first, then the one built for a colour chosen at send time (`JANUS_MAIL_BRANDABLE=1`). */
export async function buildSets(mailDir: string): Promise<void> {
	for (const brandable of ['0', '1']) {
		const build = await $`maizzle build`
			.cwd(mailDir)
			.env({ ...process.env, ['JANUS_MAIL_BRANDABLE']: brandable })
			.nothrow();
		if (build.exitCode !== 0) {
			console.error('build-mail: maizzle build failed — see its output above');
			process.exit(1);
		}
	}
}
