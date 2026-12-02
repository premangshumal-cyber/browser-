export interface ReadingSummary {
  id: number;
  url: string;
  title: string;
  saved: number;
  finished: number;
}
export interface ReadingEntry extends ReadingSummary {
  body: string;
  quote: string;
  note: string;
}
export type ReadingAction =
  | 'captureArticle'
  | 'readingList'
  | 'readingEntry'
  | 'readingUpdate'
  | 'readingDelete'
  | 'readingExport'
  | 'pagePDF'
  | 'pageImage';
