import { relations, sql } from 'drizzle-orm';
import {
  boolean,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

export const authProviderEnum = pgEnum('auth_provider', ['local', 'google']);
export const itemTypeEnum = pgEnum('item_type', ['youtube', 'article', 'document']);

export const users = pgTable('users', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  password: text('password'),
  refreshTokenHash: text('refresh_token_hash'),
  provider: authProviderEnum('provider').notNull().default('local'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date()),
});

export const capsules = pgTable('capsules', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  coverImageUrl: text('cover_image_url').notNull().default(''),
  tagsJson: text('tags_json').notNull().default('[]'),
  isPublished: boolean('is_published').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date()),
});

export const items = pgTable('items', {
  id: uuid('id').defaultRandom().primaryKey(),
  capsuleId: uuid('capsule_id')
    .notNull()
    .references(() => capsules.id, { onDelete: 'cascade' }),
  type: itemTypeEnum('type').notNull(),
  processingStatus: text('processing_status').notNull().default('pending'),
  processingError: text('processing_error').notNull().default(''),
  sourceUrl: text('source_url'),
  videoId: text('video_id'),
  thumbnailUrl: text('thumbnail_url'),
  transcriptText: text('transcript_text').notNull().default(''),
  summaryText: text('summary_text').notNull().default(''),
  highlightsJson: text('highlights_json').notNull().default('[]'),
  keywordsJson: text('keywords_json').notNull().default('[]'),
  filePath: text('file_path'),
  fileName: text('file_name'),
  fileMimeType: text('file_mime_type'),
  fileSize: integer('file_size'),
  title: text('title').notNull(),
  description: text('description').notNull().default(''),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date()),
});

export const progress = pgTable('progress', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  itemId: uuid('item_id')
    .notNull()
    .references(() => items.id, { onDelete: 'cascade' }),
  lastPositionSeconds: integer('last_position_seconds').notNull().default(0),
  lastOpenedAt: timestamp('last_opened_at', { withTimezone: true }).defaultNow().notNull(),
});

export const embeddingChunks = pgTable('embedding_chunks', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  capsuleId: uuid('capsule_id')
    .notNull()
    .references(() => capsules.id, { onDelete: 'cascade' }),
  itemId: uuid('item_id')
    .notNull()
    .references(() => items.id, { onDelete: 'cascade' }),
  pineconeId: text('pinecone_id').notNull().unique(),
  chunkIndex: integer('chunk_index').notNull(),
  contentPreview: text('content_preview').notNull(),
  metadataJson: text('metadata_json').notNull().default('{}'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const chatMessages = pgTable('chat_messages', {
  id: uuid('id').defaultRandom().primaryKey(),
  capsuleId: uuid('capsule_id')
    .notNull()
    .references(() => capsules.id, { onDelete: 'cascade' }),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  role: text('role').notNull(),
  content: text('content').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  capsules: many(capsules),
  progress: many(progress),
}));

export const capsulesRelations = relations(capsules, ({ one, many }) => ({
  user: one(users, { fields: [capsules.userId], references: [users.id] }),
  items: many(items),
  chatMessages: many(chatMessages),
}));

export const itemsRelations = relations(items, ({ one, many }) => ({
  capsule: one(capsules, { fields: [items.capsuleId], references: [capsules.id] }),
  progress: many(progress),
  embeddingChunks: many(embeddingChunks),
}));

export const progressRelations = relations(progress, ({ one }) => ({
  user: one(users, { fields: [progress.userId], references: [users.id] }),
  item: one(items, { fields: [progress.itemId], references: [items.id] }),
}));

export const embeddingChunksRelations = relations(embeddingChunks, ({ one }) => ({
  user: one(users, { fields: [embeddingChunks.userId], references: [users.id] }),
  capsule: one(capsules, { fields: [embeddingChunks.capsuleId], references: [capsules.id] }),
  item: one(items, { fields: [embeddingChunks.itemId], references: [items.id] }),
}));

export const chatMessagesRelations = relations(chatMessages, ({ one }) => ({
  user: one(users, { fields: [chatMessages.userId], references: [users.id] }),
  capsule: one(capsules, { fields: [chatMessages.capsuleId], references: [capsules.id] }),
}));

export const updatedAtSql = sql`now()`;
