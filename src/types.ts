export type PaperFormat = 'a4' | 'a3' | 'letter' | 'legal'
export type Orientation = 'portrait' | 'landscape'

export interface PdfSettings {
  format: PaperFormat
  orientation: Orientation
  marginMm: number
  fileName: string
  scale: number
}

export type DocumentStatus = 'idle' | 'converting' | 'done' | 'error'

export interface HtmlDocumentItem {
  id: string
  sourceName: string
  html: string
  fileName: string
  status?: DocumentStatus
  errorMessage?: string
}
