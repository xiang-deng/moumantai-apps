import type { AppManifest } from 'moumantai'

export const manifest: AppManifest = {
  id: 'zellij',
  version: '0.1.0',
  name: 'Zellij',
  icon: 'icon.png',
  color: '#9C27B0',  // M3 seed — purple for terminal/dev.
  description:
    'Read-only viewer for a local Zellij terminal multiplexer. Lists active panes, ' +
    'shows their viewport, and answers chat queries about pane state via the chat agent.',
}
