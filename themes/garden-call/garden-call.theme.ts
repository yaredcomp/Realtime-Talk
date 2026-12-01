// The garden-call theme. `astryx experimental theme editor` wrote this file once and never changes it again.
// The checked settings live in garden-call.settings.json and the generated garden-call.settings.ts;
// change them with `astryx experimental theme editor set garden-call ...`. Add your own changes below: they win over the settings.
import {defineTheme} from '@astryxdesign/core/theme';
import {gardenCallSettings} from './garden-call.settings';

export const gardenCallTheme = defineTheme({
  extends: gardenCallSettings,
  name: 'garden-call',
});
