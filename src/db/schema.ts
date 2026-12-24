import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const roleEnum = pgEnum('role', ['USER', 'OWNER', 'ADMIN']);
export const appTypeEnum = pgEnum('app_type', ['DOWNLOAD', 'WEB']);
export const paymentMethodEnum = pgEnum('payment_method', ['PAYPAL', 'MANUAL']);
export const paymentStatusEnum = pgEnum('payment_status', [
  'NOT_REQUIRED',
  'PENDING',
  'REVIEW',
  'PAID',
  'REJECTED',
]);
export const requestStatusEnum = pgEnum('request_status', [
  'AUTO_APPROVED',
  'DELIVERED',
  'REVOKED',
]);

export const users = pgTable('users', {
  id: text('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  username: text('username'),
  passwordHash: text('password_hash'),
  email: text('email').notNull().unique(),
  displayName: text('display_name'),
  role: roleEnum('role').default('USER').notNull(),
  canPublish: boolean('can_publish').default(false).notNull(),
  publishFeeMode: text('publish_fee_mode').default('FREE').notNull(),
  publishFeeAmount: numeric('publish_fee_amount', { precision: 12, scale: 2 })
    .default('0')
    .notNull(),
  publishFeeCurrency: text('publish_fee_currency').default('USD').notNull(),
  telegramChatId: text('telegram_chat_id'),
  emailOptIn: boolean('email_opt_in').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export interface AppCurrencyPrice {
  currency: string;
  amount: number;
}

export const apps = pgTable('apps', {
  id: text('id').primaryKey(),
  ownerId: text('owner_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  description: text('description').notNull(),
  type: appTypeEnum('type').notNull(),
  price: numeric('price', { precision: 12, scale: 2 }).default('0').notNull(),
  currency: text('currency').default('USD').notNull(),
  prices: jsonb('prices').$type<AppCurrencyPrice[]>(),
  maxActivations: integer('max_activations').default(5).notNull(),
  coverImage: text('cover_image'),
  published: boolean('published').default(false).notNull(),
  listingFeeStatus: text('listing_fee_status').default('NOT_REQUIRED').notNull(),
  listingFeeAmount: numeric('listing_fee_amount', { precision: 12, scale: 2 })
    .default('0')
    .notNull(),
  listingFeeCurrency: text('listing_fee_currency').default('USD').notNull(),
  listingFeeProofKey: text('listing_fee_proof_key'),
  listingFeeProofName: text('listing_fee_proof_name'),
  listingFeeRejectReason: text('listing_fee_reject_reason'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const appVersions = pgTable(
  'app_versions',
  {
    id: text('id').primaryKey(),
    appId: text('app_id')
      .notNull()
      .references(() => apps.id, { onDelete: 'cascade' }),
    version: text('version').notNull(),
    changelog: text('changelog'),
    isLatest: boolean('is_latest').default(false).notNull(),
    fileKey: text('file_key'),
    fileName: text('file_name'),
    fileSize: integer('file_size'),
    checksum: text('checksum'),
    checksumVerifiedAt: timestamp('checksum_verified_at'),
    externalUrl: text('external_url'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('app_versions_app_version_idx').on(table.appId, table.version),
    index('app_versions_app_latest_idx').on(table.appId, table.isLatest),
  ],
);

export const licenses = pgTable('licenses', {
  id: text('id').primaryKey(),
  key: text('key').notNull().unique(),
  appId: text('app_id')
    .notNull()
    .references(() => apps.id, { onDelete: 'cascade' }),
  userId: text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  maxActivations: integer('max_activations').default(1).notNull(),
  revokedAt: timestamp('revoked_at'),
  expiresAt: timestamp('expires_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const requests = pgTable(
  'requests',
  {
    id: text('id').primaryKey(),
    appId: text('app_id')
      .notNull()
      .references(() => apps.id, { onDelete: 'cascade' }),
    versionId: text('version_id').references(() => appVersions.id, {
      onDelete: 'set null',
    }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    status: requestStatusEnum('status').default('AUTO_APPROVED').notNull(),
    paymentMethod: paymentMethodEnum('payment_method'),
    paymentStatus: paymentStatusEnum('payment_status')
      .default('NOT_REQUIRED')
      .notNull(),
    paymentRef: text('payment_ref'),
    paymentProofKey: text('payment_proof_key'),
    paymentProofName: text('payment_proof_name'),
    paymentAmount: numeric('payment_amount', { precision: 12, scale: 2 }),
    paymentCurrency: text('payment_currency'),
    rejectReason: text('reject_reason'),
    confirmedById: text('confirmed_by_id'),
    confirmedAt: timestamp('confirmed_at'),
    licenseId: text('license_id')
      .unique()
      .references(() => licenses.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('requests_user_app_idx').on(table.userId, table.appId),
    index('requests_payment_status_idx').on(table.paymentStatus),
    index('requests_payment_ref_idx').on(table.paymentRef),
  ],
);

export const licenseActivations = pgTable(
  'license_activations',
  {
    id: text('id').primaryKey(),
    licenseId: text('license_id')
      .notNull()
      .references(() => licenses.id, { onDelete: 'cascade' }),
    machineId: text('machine_id').notNull(),
    ip: text('ip'),
    lastSeenAt: timestamp('last_seen_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('license_activations_unique_idx').on(
      table.licenseId,
      table.machineId,
    ),
  ],
);

export const downloadTokens = pgTable('download_tokens', {
  id: text('id').primaryKey(),
  requestId: text('request_id')
    .notNull()
    .references(() => requests.id, { onDelete: 'cascade' }),
  token: text('token').notNull().unique(),
  expiresAt: timestamp('expires_at').notNull(),
  usedAt: timestamp('used_at'),
  ip: text('ip'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const pushSubs = pgTable('push_subs', {
  id: text('id').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  subscription: jsonb('subscription').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const notifications = pgTable(
  'notifications',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: text('type').notNull(),
    payload: jsonb('payload').notNull(),
    readAt: timestamp('read_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('notifications_user_read_idx').on(table.userId, table.readAt)],
);

export const storedObjects = pgTable('stored_objects', {
  key: text('key').primaryKey(),
  contentType: text('content_type').notNull(),
  dataBase64: text('data_base64').notNull(),
  size: integer('size').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  apps: many(apps),
  requests: many(requests),
  licenses: many(licenses),
  notifications: many(notifications),
  pushSubs: many(pushSubs),
}));

export const appsRelations = relations(apps, ({ one, many }) => ({
  owner: one(users, { fields: [apps.ownerId], references: [users.id] }),
  versions: many(appVersions),
  requests: many(requests),
  licenses: many(licenses),
}));

export const appVersionsRelations = relations(appVersions, ({ one, many }) => ({
  app: one(apps, { fields: [appVersions.appId], references: [apps.id] }),
  requests: many(requests),
}));

export const licensesRelations = relations(licenses, ({ one, many }) => ({
  app: one(apps, { fields: [licenses.appId], references: [apps.id] }),
  user: one(users, { fields: [licenses.userId], references: [users.id] }),
  activations: many(licenseActivations),
}));

export const requestsRelations = relations(requests, ({ one }) => ({
  app: one(apps, { fields: [requests.appId], references: [apps.id] }),
  version: one(appVersions, {
    fields: [requests.versionId],
    references: [appVersions.id],
  }),
  user: one(users, { fields: [requests.userId], references: [users.id] }),
  license: one(licenses, {
    fields: [requests.licenseId],
    references: [licenses.id],
  }),
}));

export const licenseActivationsRelations = relations(
  licenseActivations,
  ({ one }) => ({
    license: one(licenses, {
      fields: [licenseActivations.licenseId],
      references: [licenses.id],
    }),
  }),
);
