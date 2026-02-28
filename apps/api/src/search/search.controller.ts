import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { SearchMode, SearchQueryDto } from './search-query.dto.js';
import { SearchService } from './search.service.js';

@Controller('search')
@UseGuards(JwtAuthGuard)
export class SearchController {
  constructor(private readonly searchService: SearchService) {}

  @Post('query')
  @Throttle({ default: { ttl: 60_000, limit: 15 } })
  query(@Body() body: SearchQueryDto) {
    const mode = body.mode ?? SearchMode.VIDEO;
    if (mode === SearchMode.WEB) {
      return this.searchService.getWebResults(body.query);
    }

    return this.searchService.getYoutubeResults(body.query, body.pageToken);
  }
}
