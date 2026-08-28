import { Fragment, type CSSProperties, type ReactNode } from 'react';
import { Box } from '@mui/material';
import type { BlockChildNode, InlineNode, InlineTextNode } from '../model/types';
import { InlineAnswerNodeView } from '../../task-editor/components/InlineAnswerNodeView';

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

export function InlineNodesView({ nodes }: { nodes: readonly InlineNode[] }): ReactNode {
  return (
    <>
      {nodes.map((node, index) => {
        if (node.type === 'text') {
          return <InlineTextNodeView key={index} node={node} />;
        }
        if (node.type === 'link') {
          return (
            <a key={index} href={node.url} target="_blank" rel="noopener noreferrer">
              {node.children.map((child) => <InlineTextNodeView key={`${index}-${child.text}`} node={child} />)}
            </a>
          );
        }
        if (node.type === 'inline-answer') {
          return <InlineAnswerNodeView key={index} node={node} />;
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
}: {
  children: readonly BlockChildNode[];
  /** Index BEFORE which to render the insertion gap (null = no gap). */
  gapIndex?: number | null;
  /** Height of the insertion gap in pixels. */
  gapHeight?: number;
  /** Persistent MATH insertions (layout-only): spacer boxes before `index`. */
  persistentGaps?: readonly { index: number; mathBlockId: string; height: number }[];
}): ReactNode {
  const visiblePersistent = persistentGaps ?? [];
  return (
    <>
      {children.map((child, index) => (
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
                  my: 0.5,
                  transition: 'height 150ms ease',
                }}
              />
            ))}
          {child.type === 'paragraph' ? (
            <p style={{ margin: 0, display: 'inline', whiteSpace: 'pre-wrap' }}>
              {child.children.length === 0 ? <br /> : <InlineNodesView nodes={child.children} />}
            </p>
          ) : (
            <p style={{ margin: 0, display: 'inline', whiteSpace: 'pre-wrap' }}>
              <InlineNodesView nodes={[child]} />
            </p>
          )}
        </Fragment>
      ))}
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
              my: 0.5,
              transition: 'height 150ms ease',
            }}
          />
        ))}
    </>
  );
}