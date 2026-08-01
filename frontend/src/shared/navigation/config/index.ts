import { sharedTargets } from './sharedTargets';
import { systemTargets } from './systemTargets';
import { adminTargets } from './adminTargets';
import { contentTargets } from './contentTargets';
import { WORKSPACE_PREFIX_MAP } from './types';

export const NAVIGATION_CONFIG = {
  ...sharedTargets,
  ...systemTargets,
  ...adminTargets,
  ...contentTargets,
};

export { WORKSPACE_PREFIX_MAP };
