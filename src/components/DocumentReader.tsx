import type { BookRecord } from '@/database/SQLite';

export interface DocumentReaderProps {
  book: BookRecord;
  uri: string;
  text: string;
  onOpenWithDevice: () => void;
  onError: (error: string) => void;
}

/** Platform-specific implementations are selected by Metro (.native / .web). */
export default function DocumentReader(_props: DocumentReaderProps) {
  return null;
}
