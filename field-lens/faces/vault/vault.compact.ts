import { defineFace } from '@moumantai/app'
import {
  scaffold,
  column,
  text,
  list,
  listItem,
  emptyState,
  pathRef,
  invokeTool,
} from '@moumantai/app/ui'
import { resolve, vaultParams, vaultViewToolDescription } from './vault.resolve.ts'

/**
 * Compact Visual Memory Vault (Wear OS round & Rokid Glasses).
 *
 * Shows up to 4 recent captures (pinned first). Tapping any capture opens
 * full detail on the Lens face (`view_lens({ capture_id })`).
 */
export default defineFace({
  id: 'vault',
  label: 'Vault',
  position: 1,
  kind: 'compact',
  params: vaultParams,
  viewToolDescription: vaultViewToolDescription,
  resolve,
  components: [
    scaffold('root', { body: 'content' }),
    column('content', ['vault_headline', 'vault_list', 'vault_empty'], {
      spacing: 8,
      horizontal_alignment: 'center',
    }),
    text('vault_headline', pathRef('/summary/headline'), {
      typography: 'labelLarge',
      text_align: 'center',
    }),
    list('vault_list', '/compact_captures', 'vault_row'),
    listItem('vault_row', pathRef('$.title'), {
      supporting: pathRef('$.compact_supporting'),
      leading_icon: pathRef('$.mode_icon'),
      action: invokeTool('view_lens', { capture_id: pathRef('$.id') }),
    }),
    ...emptyState('vault_empty', 'No saved captures yet', {
      visible: pathRef('/is_empty'),
      action: {
        label: 'Demo',
        action: invokeTool('seed_sample_captures'),
      },
    }),
  ],
})
