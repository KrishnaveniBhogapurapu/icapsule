import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { and, desc, eq } from 'drizzle-orm';
import { DatabaseService } from '../database/database.service.js';
import { items, progress } from '../database/schema.js';
import { UpsertProgressDto } from './upsert-progress.dto.js';

@Injectable()
export class ProgressService {
  private readonly logger = new Logger(ProgressService.name);

  constructor(private readonly database: DatabaseService) {}

  async upsert(userId: string, input: UpsertProgressDto) {
    this.logger.log(`upsert_progress_attempt userId=${userId} itemId=${input.itemId}`);
    const [item] = await this.database.db
      .select()
      .from(items)
      .where(eq(items.id, input.itemId))
      .limit(1);

    if (!item) {
      this.logger.warn(`upsert_progress_item_not_found userId=${userId} itemId=${input.itemId}`);
      throw new NotFoundException('Item not found');
    }

    const [existing] = await this.database.db
      .select()
      .from(progress)
      .where(and(eq(progress.userId, userId), eq(progress.itemId, input.itemId)))
      .limit(1);

    if (existing) {
      const [updated] = await this.database.db
        .update(progress)
        .set({
          lastPositionSeconds: input.lastPositionSeconds,
          lastOpenedAt: new Date(),
        })
        .where(eq(progress.id, existing.id))
        .returning();
      this.logger.log(`upsert_progress_updated userId=${userId} itemId=${input.itemId}`);
      return updated;
    }

    const [created] = await this.database.db
      .insert(progress)
      .values({
        userId,
        itemId: input.itemId,
        lastPositionSeconds: input.lastPositionSeconds,
      })
      .returning();
    this.logger.log(`upsert_progress_created userId=${userId} itemId=${input.itemId}`);

    return created;
  }

  listByUser(userId: string) {
    this.logger.log(`list_progress_by_user userId=${userId}`);
    return this.database.db
      .select()
      .from(progress)
      .where(eq(progress.userId, userId))
      .orderBy(desc(progress.lastOpenedAt));
  }
}
