import { type ClientSession, type Db, MongoError } from 'mongodb';

/** Attempts a transaction gets when the server labels its failure transient (a write conflict between concurrent rotations). */
const TRANSACTION_ATTEMPTS = 7;

/** The pause before attempt `n + 1` is random between these bounds, times `n`: at most 25 * (1 + ... + 6) = 525 ms in all. */
const BACKOFF_MIN_MS = 5;
const BACKOFF_MAX_MS = 25;

/** Jittered, so contenders that conflicted together do not come back together. */
function backoff(attempt: number): Promise<void> {
	const jitter =
		BACKOFF_MIN_MS + Math.random() * (BACKOFF_MAX_MS - BACKOFF_MIN_MS);
	return new Promise((resolve) => setTimeout(resolve, jitter * attempt));
}

/**
 * Runs `body` in a transaction and commits it, running it again when the
 * server labels the failure `TransientTransactionError`, at most
 * `TRANSACTION_ATTEMPTS` times, with a short jittered pause growing with the
 * attempt (an immediate retry meets the same contenders again, and with 8
 * callers one used up its attempts). The commit is inside the same `try`, so
 * a labelled conflict at `commitTransaction` is retried the same way. **Not the driver's `withTransaction`**, which
 * retries for up to 120 seconds: under an outage a request would hang that
 * long before the port heard of the failure.
 */
export async function inTransaction<T>(
	db: Db,
	body: (session: ClientSession) => Promise<T>,
): Promise<T> {
	return db.client.withSession(async (session) => {
		for (let attempt = 1; ; attempt += 1) {
			session.startTransaction();
			try {
				const result = await body(session);
				await commit(session);
				return result;
			} catch (error) {
				await session.abortTransaction().catch(() => undefined);
				const transient =
					error instanceof MongoError &&
					error.hasErrorLabel('TransientTransactionError');
				if (!transient || attempt === TRANSACTION_ATTEMPTS) throw error;
				await backoff(attempt);
			}
		}
	});
}

/** A commit, asked again once when the server could not say whether it landed (it is idempotent). */
async function commit(session: ClientSession): Promise<void> {
	try {
		await session.commitTransaction();
	} catch (error) {
		if (
			error instanceof MongoError &&
			error.hasErrorLabel('UnknownTransactionCommitResult')
		) {
			await session.commitTransaction();
			return;
		}
		throw error;
	}
}
