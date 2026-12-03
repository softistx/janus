import type { UserStore } from '@softistx/janus';
import {
	ExportRefused,
	type ExportReport,
	exportForClavix,
	totalSkipped,
} from './export';

export const USAGE = `usage: clavix-export [options] <output-file>

Writes the active users of a janus Mongo store as the JSON Lines that Clavix's
\`users:import\` reads. The file is created with mode 0600 and never over an
existing one. Read-only on the database. Counts only on stdout.

options:
  --type <name>         janus user type to export (default: user)
  --email-field <name>  field holding the address (default: email)
  --name-field <name>   field holding the display name (default: name)
  --mfa-report <file>   also write the externalId of each user with an active second
                        factor, one a line (mode 0600, never over a file; no secret)
  --partition <name>    janus partition of a partitioned store
  --mongo-env <name>    environment variable holding the Mongo URL (default: MONGO_URL)
  -h, --help            print this help

exit: 0 done, 1 failed or refused, 2 bad arguments`;

export interface CliArguments {
	path: string;
	type?: string;
	emailField?: string;
	nameField?: string;
	partition?: string;
	mfaReport?: string;
	mongoEnv: string;
}

const VALUE_FLAGS = {
	'--type': 'type',
	'--email-field': 'emailField',
	'--name-field': 'nameField',
	'--partition': 'partition',
	'--mfa-report': 'mfaReport',
	'--mongo-env': 'mongoEnv',
} as const;

/** `null` for bad arguments, `'help'` for `--help`. */
export function parseArguments(
	argv: readonly string[],
): CliArguments | 'help' | null {
	const parsed: Partial<CliArguments> & { mongoEnv: string } = {
		mongoEnv: 'MONGO_URL',
	};
	const positional: string[] = [];
	for (let i = 0; i < argv.length; i++) {
		const arg = argv[i] as string;
		if (arg === '-h' || arg === '--help') return 'help';
		if (arg in VALUE_FLAGS) {
			const value = argv[++i];
			if (value === undefined || value === '' || value.startsWith('-'))
				return null;
			parsed[VALUE_FLAGS[arg as keyof typeof VALUE_FLAGS]] = value;
		} else if (arg.startsWith('-')) {
			return null;
		} else {
			positional.push(arg);
		}
	}
	if (positional.length !== 1) return null;
	return { ...parsed, path: positional[0] as string };
}

export function summary(report: ExportReport): string {
	const s = report.skipped;
	return (
		`clavix-export: ${report.exported} exported ` +
		`(${report.withPassword} with a password, ${report.withoutPassword} without, ` +
		`${report.unverified} unverified); ` +
		`${totalSkipped(report)} skipped ` +
		`(${s.disabled} disabled, ${s.noEmail} no or invalid e-mail, ` +
		`${s.duplicateEmail} duplicate e-mail); ` +
		`${report.unsupportedHash} hash(es) not importable, exported without a password; ` +
		`${report.withoutKeptId} without kept id (re-key from mapping.jsonl); ` +
		`${report.withSecondFactor} with a second factor (they enrol again in Clavix; require it on the tenant first)`
	);
}

export interface RunDeps {
	/** Opens the user store, and says how to close its connection. */
	open(
		args: CliArguments,
	): Promise<{ users: UserStore; close(): Promise<void> }>;
	stdout(line: string): void;
	stderr(line: string): void;
}

/** The whole command, without touching `process`: returns the exit code. */
export async function run(
	argv: readonly string[],
	deps: RunDeps,
): Promise<number> {
	const args = parseArguments(argv);
	if (args === 'help') {
		deps.stdout(USAGE);
		return 0;
	}
	if (args === null) {
		deps.stderr(USAGE);
		return 2;
	}
	let close: (() => Promise<void>) | undefined;
	try {
		const opened = await deps.open(args);
		close = opened.close;
		const report = await exportForClavix({
			users: opened.users,
			path: args.path,
			...(args.mfaReport !== undefined && { mfaReportPath: args.mfaReport }),
			...(args.type !== undefined && { type: args.type }),
			...(args.emailField !== undefined && { emailField: args.emailField }),
			...(args.nameField !== undefined && { nameField: args.nameField }),
		});
		deps.stdout(summary(report));
		return 0;
	} catch (error) {
		// A message of ours, or a bare "failed": never the driver's text, which may carry the URL.
		deps.stderr(
			error instanceof ExportRefused
				? `clavix-export: ${error.message}`
				: 'clavix-export: failed',
		);
		return 1;
	} finally {
		await close?.().catch(() => undefined);
	}
}
