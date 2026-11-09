import type { InvitationStore } from '../../auth/port/types';

/** A method of the invitation store. */
export type InvitationMethod = keyof InvitationStore & string;

/** How the suite makes one invitation store method fail, for the outage cases. */
export interface InvitationFaults {
	/**
	 * Fails `method`, and only it: the other methods keep answering, because
	 * the outage cases read the store back to prove a rejected write changed
	 * nothing.
	 */
	fail(method: InvitationMethod): Promise<void>;
}

export interface OpenedInvitations {
	/** Empty: every case writes what it reads. */
	readonly store: InvitationStore;
	readonly faults?: InvitationFaults;
	close?(): Promise<void>;
}

export interface InvitationHarness {
	/** Called once per case, so no case sees another's invitations. */
	open(): Promise<OpenedInvitations>;
}

export interface InvitationContext {
	readonly store: InvitationStore;
	readonly faults: InvitationFaults | null;
}

export interface InvitationCase {
	readonly id: string;
	readonly group: 'invitations' | 'outage';
	readonly name: string;
	readonly needs?: 'faults';
	run(context: InvitationContext): Promise<void>;
}
