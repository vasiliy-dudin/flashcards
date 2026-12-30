import type { TableColumnId } from '../types'

/** Names of the table columns, used by the table header and the column picker. */
export const TABLE_COLUMN_LABELS: Record<TableColumnId, string> = {
  word: 'Word',
  translation: 'Translation',
  transcription: 'Transcription',
  tags: 'Tags',
  categories: 'Categories',
  interval: 'Interval',
  dueDate: 'Due date',
  createdAt: 'Created',
}
