#!/usr/bin/env bun
import type { UserStore } from '@softistx/janus';
import { run } from '../clavix-export/cli';
import { ExportRefused } from '../clavix-export/export';

// `clavix-export <file>`: see `clavix-export/cli.ts`. The Mongo store is the
// first one supported; its packages are optional peers, loaded only here.
const code = await run(process.argv.slice(2), {
	async open(args) {
		const url = process.env[args.mongoEnv];
		if (url === undefined || url === '') {
			throw new ExportRefused(`${args.mongoEnv} is not set`);
		}
		let mongoModule: typeof import('@softistx/mongo');
		let storesModule: typeof import('@softistx/janus-mongo');
		try {
			mongoModule = await import('@softistx/mongo');
			storesModule = await import('@softistx/janus-mongo');
		} catch {
			throw new ExportRefused(
				'install @softistx/janus-mongo, @softistx/mongo and mongodb next to @softistx/janus-social',
			);
		}
		const connection = await mongoModule.connectMongo(url);
		const stores = storesModule.createMongoStores(
			connection.db,
			args.partition === undefined ? {} : { partition: args.partition },
		);
		return {
			users: stores.users as UserStore,
			close: () => connection.close(),
		};
	},
	stdout: (line) => console.log(line),
	stderr: (line) => console.error(line),
});
process.exit(code);
