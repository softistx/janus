/** The OAuth screens' SDL: the viewer's side, and the administrator's. */

import { oauthAdminTypeDefs } from './admin';
import { deviceTypeDefs } from './device';
import { oauthViewerTypeDefs } from './viewer';

/** The viewer's side: consent, connected applications and the device grant's page. */
export const oauthTypeDefs: string = `${oauthViewerTypeDefs}\n${deviceTypeDefs}`;

export { oauthAdminTypeDefs };
