import { Fragment, type CSSProperties, type ReactNode } from 'react';
import { Box } from '@mui/material';
import type { BlockChildNode, InlineHighlightNode, InlineNode, InlineTextNode, ListNode, ListItemNode } from '../model/types';
import { InlineAnswerNodeView } from '../../task-editor/components/InlineAnswerNodeView';
import { InlineIconNodeView } from './InlineIconNodeView';
import { InlineBlankPill } from './InlineBlankPill';
import { CALLOUT_DEFINITIONS, isCalloutVariant } from '../model/calloutRegistry';

/**
 * Editor-independent rendering of the SchoolPoint Text AST.
 * React escapes all text content — persistent documents never contain raw HTML.
 * The AST is the source of truth: object marks (textColor / fontSize) are
 * turned into React styles, never read from the DOM and never rendered as
 * raw HTML strings.
 */

export function InlineTextNodeView({ node }: { node: InlineTextNode }): ReactNode {
  let content: ReactNode = node.text;
  let objectStyle: CSSProperties | undefined;
  if (node.marks) {
    for (const mark of node.marks) {
      if (mark === 'bold') content = <strong>{content}</strong>;
      else if (mark === 'italic') content = <em>{content}</em>;
      else if (mark === 'underline') content = <u>{content}</u>;
      else if (mark === 'strikethrough') content = <s>{content}</s>;
      else if (mark === 'inlineCode') content = <code>{content}</code>;
      else if (mark.type === 'textColor') objectStyle = { ...objectStyle, color: mark.color };
      else if (mark.type === 'fontSize') objectStyle = { ...objectStyle, fontSize: `${mark.value}px` };
    }
  }
  // One combined span, outermost — mirrors the AST → HTML surface serializer
  // (a single span carries both object marks; legacy tags stay inner).
  if (objectStyle != null) content = <span style={objectStyle}>{content}</span>;
  return content;
}

function InlineHighlightNodeView({ node }: { node: InlineHighlightNode }): ReactNode {
  if (!isCalloutVariant(node.variant)) return null;
  const def = CALLOUT_DEFINITIONS[node.variant];
  return (
    <Box
      component="span"
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 0.5,
        px: 0.75,
        py: 0.25,
        borderRadius: 1,
        bgcolor: 'action.hover',
        border: '1px solid',
        borderColor: 'divider',
        lineHeight: 'normal',
        verticalAlign: 'middle',
      }}
    >
      <Box
        component="img"
        src={def.asset}
        alt=""
        aria-hidden="true"
        sx={{ width: 20, height: 20, flexShrink: 0 }}
      />
      <Box component="span" sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
        {def.label}:
      </Box>
      <Box component="span">
        {node.children.map((child, i) => {
          if (child.type === 'text') return <InlineTextNodeView key={i} node={child} />;
          if (child.type === 'link') {
            return (
              <a key={i} href={child.url} target="_blank" rel="noopener noreferrer">
                {child.children.map((c) => <InlineTextNodeView key={`${i}-${c.text}`} node={c} />)}
              </a>
            );
          }
          return null;
        })}
      </Box>
    </Box>
  );
}

function ListItemNodeView({ item, blockId }: { item: ListItemNode; blockId?: string }): ReactNode {
  return (
    <li style={{ listStylePosition: 'outside', paddingLeft: '1em', marginBottom: '0.25em' }}>
      <Box component="div" sx={{ display: 'flex', flexDirection: 'column', gap: 0.25 }}>
        {item.children.map((child, index) => (
          <Fragment key={index}>
            {child.type === 'paragraph' ? (
              <p style={{ margin: 0, display: 'inline', whiteSpace: 'pre-wrap' }}>
                {child.children.length === 0 ? <br /> : <InlineNodesView nodes={child.children} blockId={blockId} />}
              </p>
            ) : child.type === 'list' ? (
              <ListNodeView list={child} blockId={blockId} />
            ) : (
              <p style={{ margin: 0, display: 'inline', whiteSpace: 'pre-wrap' }}>
                <InlineNodesView nodes={[child]} blockId={blockId} />
              </p>
            )}
          </Fragment>
        ))}
      </Box>
    </li>
  );
}

function ListNodeView({ list, blockId }: { list: ListNode; blockId?: string }): ReactNode {
  const Tag = list.ordered ? 'ol' : 'ul';
  return (
    <Box component={Tag} sx={{ margin: 0, paddingLeft: '1.5em', listStylePosition: 'outside' }}>
      {list.items.map((item, index) => (
        <ListItemNodeView key={index} item={item} blockId={blockId} />
      ))}
    </Box>
  );
}

export function InlineNodesView({ nodes, blockId }: { nodes: readonly InlineNode[]; blockId?: string }): ReactNode {
  if (!Array.isArray(nodes)) return null;
  return (
    <>
      {nodes.map((node, index) => {
        if (node == null || typeof node !== 'object') return null;
        if (node.type === 'text') {
          return <InlineTextNodeView key={index} node={node} />;
        }
        if (node.type === 'link') {
          return (
            <a key={index} href={node.url} target="_blank" rel="noopener noreferrer">
              {node.children.map((child: import('../model/types').InlineTextNode) => <InlineTextNodeView key={`${index}-${child.text}`} node={child} />)}
            </a>
          );
        }
        if (node.type === 'inline-answer') {
          if (blockId != null) return <InlineBlankPill key={index} node={node} blockId={blockId} />;
          return <InlineAnswerNodeView key={index} node={node} />;
        }
        if (node.type === 'inline-highlight') {
          return <InlineHighlightNodeView key={index} node={node} />;
        }
        if (node.type === 'inline-icon') {
          return <InlineIconNodeView key={index} node={node} />;
        }
        return null;
      })}
    </>
  );
}

/**
 * Renders `children` where paragraphs are blocks and inline nodes are
 * single-line paragraphs.
 *
 * An empty paragraph keeps its full line height via an explicit <br> —
 * exactly like the editing surface paints it (`<p><br></p>`). Without the
 * line box an empty <p> collapses to zero height, so blank lines created with
 * Enter would visibly disappear the moment the block leaves editing mode.
 *
 * Two spacer layers render before a paragraph:
 *  - the transient insertion preview (`gapIndex`, dashed box, `data-insertion-gap`),
 *  - the persistent MATH insertions (`persistentGaps`, invisible reserve
 *    boxes, `data-persistent-gap`) that keep the dropped MATH from covering
 *    the paragraphs without ever touching the document content.
 */
export function ParagraphNodesView({
  children,
  gapIndex,
  gapHeight,
  persistentGaps,
  blockId,
  maxContentHeight,
}: {
  children: readonly BlockChildNode[];
  /** Index BEFORE which to render the insertion gap (null = no gap). */
  gapIndex?: number | null;
  /** Height of the insertion gap in pixels. */
  gapHeight?: number;
  /** Persistent MATH insertions (layout-only): spacer boxes before `index`. */
  persistentGaps?: readonly { index: number; mathBlockId: string; height: number }[];
  blockId?: string;
  /** Maximum content height in px (flow units for canvas blocks). When set, the content will be capped at this height with internal vertical scrolling. */
  maxContentHeight?: number | null;
}): ReactNode {
  const visiblePersistent = persistentGaps ?? [];
  if (!Array.isArray(children)) return null;
  return (
    <Box
      sx={{
        maxHeight: maxContentHeight != null ? maxContentHeight : undefined,
        overflowY: maxContentHeight != null ? 'auto' : undefined,
        overflowX: 'hidden',
        // Thin scrollbar
        '&::-webkit-scrollbar': { width: 6 },
        '&::-webkit-scrollbar-track': { background: 'transparent' },
        '&::-webkit-scrollbar-thumb': {
          backgroundColor: 'divider',
          borderRadius: 3,
          '&:hover': { backgroundColor: 'text.secondary' },
        },
        scrollbarWidth: 'thin',
        scrollbarColor: 'divider transparent',
      }}
    >
      {children.map((child, index) => {
        if (child == null || typeof child !== 'object') return null;
        return (
        <Fragment key={index}>
          {gapIndex === index && gapHeight != null && gapHeight > 0 && (
            <Box
              data-insertion-gap
              sx={{
                height: gapHeight,
                transition: 'height 150ms ease',
                borderRadius: 0.5,
                border: '2px dashed',
                borderColor: 'primary.light',
                bgcolor: 'action.hover',
                opacity: 0.6,
                my: 0.5,
              }}
            />
          )}
          {visiblePersistent
            .filter((gap) => gap.index === index)
            .map((gap) => (
              <Box
                key={`persistent-${gap.mathBlockId}`}
                data-persistent-gap
                data-math-block-id={gap.mathBlockId}
                sx={{
                  height: gap.height,
                  // For index 0, don't add top margin to avoid empty space at block top
                  ...(index === 0 ? { mt: 0, mb: 0.5 } : { my: 0.5 }),
                  transition: 'height 150ms ease',
                }}
              />
            ))}
          {child.type === 'paragraph' ? (
            <p style={{ margin: 0, display: 'inline', whiteSpace: 'pre-wrap' }}>
              {child.children.length === 0 ? <br /> : <InlineNodesView nodes={child.children} blockId={blockId} />}
            </p>
          ) : child.type === 'list' ? (
            <ListNodeView list={child} blockId={blockId} />
          ) : (
            <p style={{ margin: 0, display: 'inline', whiteSpace: 'pre-wrap' }}>
              <InlineNodesView nodes={[child]} blockId={blockId} />
            </p>
          )}
        </Fragment>
        );
      })}
      {gapIndex === children.length && gapHeight != null && gapHeight > 0 && (
        <Box
          data-insertion-gap
          sx={{
            height: gapHeight,
            transition: 'height 150ms ease',
            borderRadius: 0.5,
            border: '2px dashed',
            borderColor: 'primary.light',
            bgcolor: 'action.hover',
            opacity: 0.6,
            my: 0.5,
          }}
        />
      )}
      {visiblePersistent
        .filter((gap) => gap.index === children.length)
        .map((gap) => (
          <Box
            key={`persistent-${gap.mathBlockId}`}
            data-persistent-gap
            data-math-block-id={gap.mathBlockId}
            sx={{
              height: gap.height,
              // For index 0 (empty children), don't add top margin
              ...(children.length === 0 ? { mt: 0, mb: 0.5 } : { my: 0.5 }),
              transition: 'height 150ms ease',
            }}
          />
        ))}
    </Box>
  );
}