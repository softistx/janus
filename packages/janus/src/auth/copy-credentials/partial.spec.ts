import { describe, expect, it } from 'bun:test';
import { copiedBeforeFailure, markPartial } from './partial';
import type { CopyCredentialsReport } from './types';

const stayed = { password: 'copied' } as unknown as CopyCredentialsReport;

describe('a shared error object carries the report of the last run that failed on it', () => {
	it('forgets the first run when the second leaves nothing', () => {
		const shared = new Error('store down');
		markPartial(shared, stayed);
		expect(copiedBeforeFailure(shared)).toBe(stayed);
		markPartial(shared, undefined);
		expect(copiedBeforeFailure(shared)).toBeUndefined();
	});
});
