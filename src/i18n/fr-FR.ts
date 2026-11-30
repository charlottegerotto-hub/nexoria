/** fr-FR — default and reference locale (complete). */
import type { Dictionary } from './index';
import { frContent } from './fr-content';
import { frDesc } from './fr-desc';
import { frUi } from './fr-ui';

export const fr: Dictionary = { ...frContent, ...frDesc, ...frUi };
