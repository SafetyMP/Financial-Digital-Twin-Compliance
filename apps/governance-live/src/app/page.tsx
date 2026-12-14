import Workspace from '../../../governance-console/src/components/Workspace';

import { APP_SWITCHER_ORDER, DEFAULT_CONSOLE_URLS, JOURNEYS } from '../../../../packages/console-shell/src/journeys';

const consoles = APP_SWITCHER_ORDER.map(id => ({ id, label: JOURNEYS[id].label, url: DEFAULT_CONSOLE_URLS[id] }));

export default function Page() {
  return <Workspace mode="connected" consoles={consoles} />;
}
