import { ChatOpenAI } from '@langchain/openai';
import { BadGatewayException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { readFile } from 'node:fs/promises';
import { isAbsolute, resolve } from 'node:path';
import { inspect } from 'node:util';

type TavilyResult = {
  title: string;
  url: string;
  content: string;
};

type YoutubeSearchResult = {
  videoId: string;
  title: string;
  channel: string;
  thumbnailUrl: string;
  embedUrl: string;
  watchUrl: string;
  publishedAt: string;
};

type YoutubeSearchResponse = {
  mode: 'video';
  query: string;
  results: YoutubeSearchResult[];
  nextPageToken?: string;
};

type WebSearchResponse = {
  mode: 'web';
  query: string;
  title: string;
  summaryBullets: string[];
  keyConcepts: string[];
  relatedTopics: string[];
  sources: Array<{ url: string; title: string; description: string }>;
  rawSources: TavilyResult[];
};

type YoutubeApiResponse = {
  nextPageToken?: string;
  items?: Array<{
    id?: {
      videoId?: string;
    };
    snippet?: {
      title?: string;
      channelTitle?: string;
      publishedAt?: string;
      thumbnails?: {
        high?: { url?: string };
        medium?: { url?: string };
        default?: { url?: string };
      };
    };
  }>;
};

type YoutubeFetchMode = 'api' | 'mock';

@Injectable()
export class SearchService {
  private readonly logger = new Logger(SearchService.name);
  private readonly llm: ChatOpenAI;
  private readonly youtubeFetchMode: YoutubeFetchMode;
  private readonly youtubeMockFilePath: string;
  private resolvedYoutubeMockFilePath: string | null = null;
  private youtubeMockResponse: YoutubeSearchResponse | null = null;

  constructor(private readonly config: ConfigService) {
    this.llm = new ChatOpenAI({
      apiKey: this.config.getOrThrow<string>('OPENAI_API_KEY'),
      model: this.config.get<string>('OPENAI_CHAT_MODEL', 'gpt-4.1-mini'),
      temperature: 0.2,
    });
    this.youtubeFetchMode = this.resolveYoutubeFetchMode();
    this.youtubeMockFilePath = this.config.get<string>('YOUTUBE_MOCK_FILE', '.mock/youtube-search-response.json');
  }

  async getYoutubeResults(query: string, pageToken?: string): Promise<YoutubeSearchResponse> {
    if (this.youtubeFetchMode === 'mock') {
      return this.getMockYoutubeResults(query);
    }

    const apiKey = this.config.get<string>('YOUTUBE_API_KEY');
    if (!apiKey) {
      throw new ServiceUnavailableException(
        'Video search is not configured. Set YOUTUBE_API_KEY in the API environment.',
      );
    }
    const params = new URLSearchParams({
      part: 'snippet',
      type: 'video',
      q: query,
      maxResults: '10',
      key: apiKey,
    });

    if (pageToken?.trim()) {
      params.set('pageToken', pageToken.trim());
    }

    const url = `https://www.googleapis.com/youtube/v3/search?${params.toString()}`;

    let response: Response;
    try {
      response = await fetch(url);
    } catch (error) {
      this.logger.error(`YouTube request failed for query "${query}"`, error instanceof Error ? error.stack : undefined);
      throw new BadGatewayException('YouTube search request failed');
    }

    if (!response.ok) {
      const body = await response.text();
      this.logger.error(`YouTube API error: ${response.status} ${body}`);
      throw new BadGatewayException(`YouTube search failed (${response.status}). Verify YOUTUBE_API_KEY and quota.`);
    }

    const data = (await response.json()) as YoutubeApiResponse;
    this.logger.log(`youtube_api_response query="${query}" payload=${this.serializeForLog(data)}`);
    const results = this.mapYoutubeApiItems(data.items);

    return {
      mode: 'video',
      query,
      results,
      nextPageToken: data.nextPageToken,
    };
  }

  async getWebResults(query: string): Promise<WebSearchResponse> {
    const results = await this.fetchTavily(query);
    const unique = this.dedupeByUrl(results).slice(0, 8);

    const sourcesText = unique
      .map((item, idx) => `Source ${idx + 1}: ${item.title}\nURL: ${item.url}\nSnippet: ${item.content}`)
      .join('\n\n');

    const prompt = `You are a precise research assistant.\n\nUser query: ${query}\n\nUse the sources to produce JSON only with this schema:\n{\n  \"title\": string,\n  \"summaryBullets\": string[5..8],\n  \"keyConcepts\": string[5..10],\n  \"relatedTopics\": string[3..8],\n  \"sourceNotes\": [{\"url\": string, \"title\": string, \"description\": string}]\n}\n\nRules:\n- Ground claims in the sources.\n- Keep bullets concise and clear.\n- Prefer concrete facts over generic commentary.\n- In sourceNotes, include only URLs from provided sources.\n\nSources:\n${sourcesText}`;

    const llmResponse = await this.llm.invoke(prompt);
    const content = typeof llmResponse.content === 'string' ? llmResponse.content : JSON.stringify(llmResponse.content);
    const parsed = this.safeJsonParse(content);

    const sourceNotes = this.coerceSourceNotes(parsed.sourceNotes);
    const sourceLookup = new Map(unique.map((x) => [x.url, x]));
    const cleanedSources = sourceNotes.length
      ? sourceNotes
          .filter((x) => sourceLookup.has(x.url))
          .map((x) => ({
            url: x.url,
            title: x.title || sourceLookup.get(x.url)?.title || 'Untitled',
            description: x.description || sourceLookup.get(x.url)?.content?.slice(0, 180) || '',
          }))
      : unique.map((x) => ({
          url: x.url,
          title: x.title,
          description: x.content.slice(0, 180),
        }));

    return {
      mode: 'web',
      query,
      title: this.coerceString(parsed.title, `Search: ${query}`),
      summaryBullets: this.coerceStringArray(parsed.summaryBullets, 5, 8),
      keyConcepts: this.coerceStringArray(parsed.keyConcepts, 5, 10),
      relatedTopics: this.coerceStringArray(parsed.relatedTopics, 3, 8),
      sources: cleanedSources,
      rawSources: unique,
    };
  }

  private async fetchTavily(query: string): Promise<TavilyResult[]> {
    const response = await fetch('https://api.tavily.com/search', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        api_key: this.config.getOrThrow<string>('TAVILY_API_KEY'),
        query,
        max_results: 10,
        search_depth: 'advanced',
        include_answer: false,
      }),
    });

    if (!response.ok) {
      const text = await response.text();
      throw new BadGatewayException(`Tavily request failed (${response.status}): ${text}`);
    }

    const data = (await response.json()) as { results?: TavilyResult[] };
    return data.results ?? [];
  }

  private dedupeByUrl(results: TavilyResult[]) {
    const seen = new Set<string>();
    return results.filter((result) => {
      if (seen.has(result.url)) return false;
      seen.add(result.url);
      return true;
    });
  }

  private safeJsonParse(input: string) {
    const trimmed = input.trim();
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start === -1 || end === -1 || end <= start) return {} as Record<string, unknown>;

    try {
      return JSON.parse(trimmed.slice(start, end + 1)) as Record<string, unknown>;
    } catch {
      return {} as Record<string, unknown>;
    }
  }

  private coerceSourceNotes(value: unknown): Array<{ url: string; title: string; description: string }> {
    if (!Array.isArray(value)) return [];

    return value
      .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
      .map((item) => ({
        url: this.coerceString(item.url),
        title: this.coerceString(item.title),
        description: this.coerceString(item.description),
      }))
      .filter((item) => Boolean(item.url));
  }

  private coerceString(value: unknown, fallback = ''): string {
    return typeof value === 'string' ? value : fallback;
  }

  private coerceStringArray(value: unknown, min: number, max: number): string[] {
    const arr = Array.isArray(value) ? value.filter((x) => typeof x === 'string') : [];
    return arr.slice(0, max).concat(Array.from({ length: Math.max(0, min - arr.length) }, () => '')).filter(Boolean);
  }

  private resolveYoutubeFetchMode(): YoutubeFetchMode {
    const mode = this.config.get<string>('YOUTUBE_FETCH_MODE', 'api').toLowerCase();
    return mode === 'mock' ? 'mock' : 'api';
  }

  private async getMockYoutubeResults(query: string): Promise<YoutubeSearchResponse> {
    const data = await this.loadMockYoutubeResponse();
    return {
      ...data,
      mode: 'video',
      query,
    };
  }

  private async loadMockYoutubeResponse(): Promise<YoutubeSearchResponse> {
    if (this.youtubeMockResponse) {
      return this.youtubeMockResponse;
    }

    const candidates = this.getYoutubeMockFileCandidates();
    let lastError: NodeJS.ErrnoException | null = null;

    for (const candidate of candidates) {
      try {
        const raw = await readFile(candidate, 'utf8');
        const parsed = JSON.parse(raw) as YoutubeSearchResponse | YoutubeApiResponse;

        this.youtubeMockResponse = this.normalizeMockYoutubeResponse(parsed);
        this.resolvedYoutubeMockFilePath = candidate;
        this.logger.log(`Loaded YouTube mock file from ${candidate}`);
        return this.youtubeMockResponse;
      } catch (error) {
        lastError = error as NodeJS.ErrnoException;
      }
    }

    const candidateList = candidates.join(', ');
    const message = lastError?.message ?? 'Unknown error';
    this.logger.error(`Failed to load YouTube mock file. Tried: ${candidateList}. Last error: ${message}`);
    throw new ServiceUnavailableException(
      'YouTube mock mode is enabled but mock file could not be loaded. Check YOUTUBE_MOCK_FILE path.',
    );
  }

  private getYoutubeMockFileCandidates(): string[] {
    if (this.resolvedYoutubeMockFilePath) {
      return [this.resolvedYoutubeMockFilePath];
    }

    if (isAbsolute(this.youtubeMockFilePath)) {
      return [this.youtubeMockFilePath];
    }

    const cwd = process.cwd();
    const candidates = [
      resolve(cwd, this.youtubeMockFilePath),
      resolve(cwd, '..', this.youtubeMockFilePath),
      resolve(cwd, '..', '..', this.youtubeMockFilePath),
    ];

    return Array.from(new Set(candidates));
  }

  private normalizeMockYoutubeResponse(parsed: YoutubeSearchResponse | YoutubeApiResponse): YoutubeSearchResponse {
    const parsedAsRaw = parsed as YoutubeApiResponse;
    if (Array.isArray(parsedAsRaw.items)) {
      return {
        mode: 'video',
        query: 'mock-query',
        results: this.mapYoutubeApiItems(parsedAsRaw.items),
        nextPageToken: this.coerceString(parsedAsRaw.nextPageToken) || undefined,
      };
    }

    const parsedAsNormalized = parsed as YoutubeSearchResponse;
    return {
      mode: 'video',
      query: this.coerceString(parsedAsNormalized.query, 'mock-query'),
      results: Array.isArray(parsedAsNormalized.results) ? parsedAsNormalized.results : [],
      nextPageToken: this.coerceString(parsedAsNormalized.nextPageToken) || undefined,
    };
  }

  private mapYoutubeApiItems(items?: YoutubeApiResponse['items']): YoutubeSearchResult[] {
    return (items ?? [])
      .map((item): YoutubeSearchResult | null => {
        const videoId = item.id?.videoId;
        if (!videoId) return null;

        const snippet = item.snippet;
        const title = snippet?.title ?? 'Untitled video';
        const channel = snippet?.channelTitle ?? 'Unknown channel';
        const thumbnailUrl =
          snippet?.thumbnails?.high?.url ??
          snippet?.thumbnails?.medium?.url ??
          snippet?.thumbnails?.default?.url ??
          '';

        return {
          videoId,
          title,
          channel,
          thumbnailUrl,
          embedUrl: `https://www.youtube.com/embed/${videoId}`,
          watchUrl: `https://www.youtube.com/watch?v=${videoId}`,
          publishedAt: snippet?.publishedAt ?? '',
        };
      })
      .filter((item): item is YoutubeSearchResult => item !== null);
  }

  private serializeForLog(value: unknown) {
    try {
      return JSON.stringify(value);
    } catch {
      return inspect(value, {
        depth: null,
        maxArrayLength: null,
        maxStringLength: null,
        breakLength: 140,
      });
    }
  }
}
