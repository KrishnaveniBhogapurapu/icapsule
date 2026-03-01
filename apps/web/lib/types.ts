export type SearchMode = 'video' | 'web';

export type CapsuleSummary = {
  id: string;
  userId: string;
  title: string;
  description: string;
  coverImageUrl: string;
  tags: string[];
  isPublished: boolean;
  createdAt: string;
  updatedAt: string;
  itemCount: number;
  lastUpdatedAt: string;
};

export type CapsuleItem = {
  id: string;
  capsuleId: string;
  type: 'youtube' | 'article' | 'document';
  processingStatus?:
    | 'pending'
    | 'processing'
    | 'ready'
    | 'failed_invalid_video'
    | 'failed_no_transcript'
    | 'failed_transcript_too_short'
    | 'failed_embedding'
    | 'failed_processing';
  processingError?: string;
  sourceUrl?: string | null;
  videoId?: string | null;
  thumbnailUrl?: string | null;
  transcriptText?: string;
  summaryText?: string;
  highlightsJson?: string;
  keywordsJson?: string;
  filePath?: string | null;
  fileName?: string | null;
  fileMimeType?: string | null;
  fileSize?: number | null;
  title: string;
  description: string;
  createdAt: string;
};

export type CreateItemInput = {
  capsuleId: string;
  type: 'youtube' | 'article' | 'document';
  sourceUrl?: string;
  videoId?: string;
  thumbnailUrl?: string;
  filePath?: string;
  fileName?: string;
  fileMimeType?: string;
  fileSize?: number;
  title: string;
  description?: string;
};

export type CreateItemUploadUrlInput = {
  capsuleId: string;
  fileName: string;
  contentType: string;
  fileSize: number;
};

export type CreateItemUploadUrlResponse = {
  uploadUrl: string;
  fileUrl: string;
  filePath: string;
  expiresIn: number;
};

export type CreateCapsuleCoverUploadUrlInput = {
  fileName: string;
  contentType: string;
  fileSize: number;
};

export type CreateCapsuleCoverUploadUrlResponse = {
  uploadUrl: string;
  fileUrl: string;
  filePath: string;
  expiresIn: number;
};

export type PublishedCapsuleSummary = CapsuleSummary & {
  authorName: string;
};

export type PublishedCapsuleItem = {
  id: string;
  type: 'youtube' | 'article' | 'document';
  title: string;
  description: string;
  sourceUrl?: string | null;
  createdAt: string;
};

export type PublishedCapsuleDetail = {
  capsule: PublishedCapsuleSummary;
  items: PublishedCapsuleItem[];
};

export type CreateCapsuleInput = {
  title: string;
  description?: string;
  coverImageUrl?: string;
  tags?: string[];
  isPublished?: boolean;
};

export type UpdateCapsuleInput = {
  title?: string;
  description?: string;
  coverImageUrl?: string;
  tags?: string[];
  isPublished?: boolean;
};

export type VideoSearchResult = {
  videoId: string;
  title: string;
  channel: string;
  thumbnailUrl: string;
  embedUrl: string;
  watchUrl: string;
  publishedAt: string;
};

export type VideoSearchResponse = {
  mode: 'video';
  query: string;
  results: VideoSearchResult[];
  nextPageToken?: string;
};

export type WebSearchResponse = {
  mode: 'web';
  query: string;
  title: string;
  summaryBullets: string[];
  keyConcepts: string[];
  relatedTopics: string[];
  sources: Array<{ title: string; url: string; description: string }>;
  rawSources?: Array<{ title: string; url: string; content: string }>;
};

export type SearchResponse = VideoSearchResponse | WebSearchResponse;
