import { Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { DatabaseService } from '../database/database.service.js';
import { users } from '../database/schema.js';

@Injectable()
export class UsersService {
  constructor(private readonly database: DatabaseService) {}

  async findByEmail(email: string) {
    const [user] = await this.database.db
      .select()
      .from(users)
      .where(eq(users.email, email))
      .limit(1);
    return user ?? null;
  }

  async findById(id: string) {
    const [user] = await this.database.db
      .select()
      .from(users)
      .where(eq(users.id, id))
      .limit(1);
    return user ?? null;
  }

  async createLocalUser(input: { name: string; email: string; passwordHash: string }) {
    const [user] = await this.database.db
      .insert(users)
      .values({
        name: input.name,
        email: input.email,
        password: input.passwordHash,
        provider: 'local',
      })
      .returning();
    return user;
  }

  async updateRefreshTokenHash(userId: string, refreshTokenHash: string | null) {
    await this.database.db
      .update(users)
      .set({ refreshTokenHash })
      .where(eq(users.id, userId));
  }
}
