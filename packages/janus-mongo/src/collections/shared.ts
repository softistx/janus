import { z } from 'zod';

/** Anything JSON. The core validated it against the application's schema already. */
export const jsonObject = z.record(z.string(), z.unknown());
export const at = z.date();
