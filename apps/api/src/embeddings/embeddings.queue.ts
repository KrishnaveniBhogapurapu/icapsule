export const EMBEDDINGS_QUEUE_NAME = 'embeddings';

export const PROCESS_YOUTUBE_TRANSCRIPT_JOB = 'PROCESS_YOUTUBE_TRANSCRIPT';
export const PROCESS_RESOURCE_INGEST_JOB = 'PROCESS_RESOURCE_INGEST';

export type ProcessYoutubeTranscriptJobPayload = {
  resourceId: string;
  videoId: string;
  userId: string;
  capsuleId: string;
  sourceUrl?: string | null;
  title: string;
};

export type ProcessResourceIngestJobPayload = {
  resourceId: string;
  itemType: 'article' | 'document';
  userId: string;
  capsuleId: string;
  title: string;
  sourceUrl?: string | null;
  filePath?: string | null;
  fileMimeType?: string | null;
  fileName?: string | null;
};
