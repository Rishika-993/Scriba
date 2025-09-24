import { sqliteTable, integer, text } from 'drizzle-orm/sqlite-core';

export const users = sqliteTable('users', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  createdAt: text('created_at').notNull(),
});

export const documents = sqliteTable('documents', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  ownerId: integer('owner_id').references(() => users.id).notNull(),
  title: text('title').notNull(),
  s3Key: text('s3_key').notNull(),
  s3Bucket: text('s3_bucket').notNull(),
  s3Etag: text('s3_etag'),
  pageCount: integer('page_count').default(0),
  createdAt: text('created_at').notNull(),
});

export const annotations = sqliteTable('annotations', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  documentId: integer('document_id').references(() => documents.id).notNull(),
  userId: integer('user_id').references(() => users.id).notNull(),
  pageNumber: integer('page_number').notNull(),
  type: text('type', { enum: ['highlight', 'note', 'rect'] }).notNull(),
  rect: text('rect', { mode: 'json' }), // {x, y, width, height}
  color: text('color'), // varchar(16) equivalent
  comment: text('comment'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
  version: integer('version').default(1),
});

export const annotationEvents = sqliteTable('annotation_events', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  annotationId: integer('annotation_id').references(() => annotations.id).notNull(),
  userId: integer('user_id').references(() => users.id).notNull(),
  eventType: text('event_type', { enum: ['created', 'updated', 'deleted'] }).notNull(),
  payload: text('payload', { mode: 'json' }),
  createdAt: text('created_at').notNull(),
});

export const documentCollaborators = sqliteTable('document_collaborators', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  documentId: integer('document_id').references(() => documents.id).notNull(),
  userId: integer('user_id').references(() => users.id).notNull(),
  role: text('role', { enum: ['owner', 'editor', 'viewer'] }).notNull(),
  createdAt: text('created_at').notNull(),
});