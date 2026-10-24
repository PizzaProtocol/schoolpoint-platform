import type { ReactNode } from 'react';
import { Box } from '@mui/material';
import type { CalloutBlock } from '../../model/types';
import type { BlockDefinition } from '../../registry/blockRegistry';
import { createCalloutBlock } from '../../model/adapters';
import { CALLOUT_DEFINITIONS, type CalloutVariant } from '../../model/calloutRegistry';
import { useEditorStore } from '../../model/editorStore';
import { ChildrenBlockEditor } from '../shared/ChildrenBlockEditor';
import { ParagraphNodesView } from '../../components/InlineNodesView';
import { CalloutVariantSelector } from '../../components/CalloutVariantSelector';

function CalloutBlockRenderer({ block }: { block: CalloutBlock }): ReactNode {
  const def = CALLOUT_DEFINITIONS[block.data.variant];
  return (
    <Box
      sx={{
        display: 'flex',
        gap: 1.5,
        p: 1.75,
        borderRadius: 2,
        bgcolor: 'action.hover',
        border: '1px solid',
        borderColor: 'divider',
        '& p': { m: 0 },
        '& p + p': { mt: 0.75 },
      }}
    >
      <Box
        component="img"
        src={def.asset}
        alt=""
        aria-hidden="true"
        sx={{ width: 24, height: 24, flexShrink: 0, mt: 0.125 }}
      />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <ParagraphNodesView children={block.data.children} />
      </Box>
    </Box>
  );
}

function CalloutBlockEditor({
  block,
  readOnly,
}: {
  block: CalloutBlock;
  readOnly?: boolean;
}): ReactNode {
  const handleVariantChange = (variant: CalloutVariant): void => {
    // updateBlock patches replace data wholesale: spread preserves children.
    useEditorStore.getState().updateBlock(block.id, () => ({ ...block.data, variant }));
  };

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
      {!readOnly && (
        <CalloutVariantSelector
          value={block.data.variant}
          onChange={handleVariantChange}
        />
      )}
      <ChildrenBlockEditor
        block={block}
        placeholder="Важное замечание…"
        readOnly={readOnly}
      />
    </Box>
  );
}

export const calloutBlockDefinition: BlockDefinition<CalloutBlock> = {
  type: 'CALLOUT',
  label: 'Важно',
  description: 'Выделенный блок-вставка',
  icon: <Box component="img" src={CALLOUT_DEFINITIONS.idea.asset} alt="" aria-hidden="true" sx={{ width: 20, height: 20 }} />,
  createDefault: () => createCalloutBlock(),
  render: (block) => <CalloutBlockRenderer block={block} />,
  editor: (props) => <CalloutBlockEditor block={props.block} readOnly={props.readOnly} />,
};

export type { CalloutBlock };