import { Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq } from 'drizzle-orm';
import { DatabaseService } from '../database/database.service.js';
import { items, progress } from '../database/schema.js';
import { UpsertProgressDto } from './upsert-progress.dto.js';

@Injectable()
export class ProgressService {
  constructor(private readonly database: DatabaseService) {}

  async upsert(userId: string, input: UpsertProgressDto) {
    const [item] = await this.database.db
      .select()
      .from(items)
      .where(eq(items.id, input.itemId))
      .limit(1);

    if (!item) {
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

    return created;
  }

  listByUser(userId: string) {
    return this.database.db
      .select()
      .from(progress)
      .where(eq(progress.userId, userId))
      .orderBy(desc(progress.lastOpenedAt));
  }
}
