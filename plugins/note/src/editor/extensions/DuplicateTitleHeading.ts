import { Extension } from '@tiptap/core'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet, EditorView } from '@tiptap/pm/view'

export const duplicateTitleHeadingKey = new PluginKey<string>('duplicateTitleHeading')

/**
 * Many imported notes carry their title twice: once as document metadata
 * (the title field above the editor) and again as the first H1 in the body.
 * When the first block is a level-1 heading whose text matches the current
 * title, hide it. Presentation only - the document is never modified, so
 * renaming the title brings the heading back instead of losing content.
 */
function normalizeTitle(text: string): string {
  return text.trim().replace(/\s+/g, ' ').toLowerCase()
}

function buildDecorations(
  doc: import('@tiptap/pm/model').Node,
  title: string
): DecorationSet {
  const wanted = normalizeTitle(title)
  if (!wanted) return DecorationSet.empty

  const first = doc.firstChild
  if (!first || first.type.name !== 'heading' || first.attrs.level !== 1) {
    return DecorationSet.empty
  }
  if (normalizeTitle(first.textContent) !== wanted) return DecorationSet.empty

  return DecorationSet.create(doc, [
    Decoration.node(0, first.nodeSize, {
      class: 'rg-duplicate-title-heading',
      'data-rg-duplicate-title': 'true',
    }),
  ])
}

export const DuplicateTitleHeading = Extension.create({
  name: 'duplicateTitleHeading',

  addProseMirrorPlugins() {
    return [
      new Plugin<string>({
        key: duplicateTitleHeadingKey,
        state: {
          init: () => '',
          apply: (tr, value) => tr.getMeta(duplicateTitleHeadingKey) ?? value,
        },
        props: {
          decorations(state) {
            return buildDecorations(state.doc, duplicateTitleHeadingKey.getState(state) ?? '')
          },
        },
      }),
    ]
  },
})

/** Pushes the current document title into the editor so decorations refresh. */
export function applyDuplicateTitleHeading(view: EditorView, title: string) {
  view.dispatch(
    view.state.tr.setMeta(duplicateTitleHeadingKey, title).setMeta('addToHistory', false)
  )
}
