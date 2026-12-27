import {
  boolean,
  customType,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  role: text('role').notNull().default('member'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const eventSettings = pgTable('event_settings', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  subtitle: text('subtitle').notNull(),
  ceremonyDate: text('ceremony_date').notNull(),
  venueName: text('venue_name').notNull(),
  venueAddress: text('venue_address').notNull(),
  dressCode: text('dress_code').notNull(),
  votingOpen: boolean('voting_open').notNull().default(true),
  nominationsOpen: boolean('nominations_open').notNull().default(true),
  nominationsCloseAt: text('nominations_close_at'),
  showcasePublished: boolean('showcase_published').notNull().default(true),
  seeded: boolean('seeded').notNull().default(false),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const categories = pgTable('categories', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  description: text('description').notNull(),
  displayOrder: integer('display_order').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const nominations = pgTable('nominations', {
  id: serial('id').primaryKey(),
  referenceCode: text('reference_code').notNull().unique(),
  categoryId: integer('category_id')
    .references(() => categories.id, { onDelete: 'restrict' })
    .notNull(),
  nominationType: text('nomination_type').notNull(),
  nomineeName: text('nominee_name').notNull(),
  nomineeTitle: text('nominee_title').notNull(),
  nomineeOrg: text('nominee_org').notNull(),
  nomineeEmail: text('nominee_email').notNull(),
  nomineePhone: text('nominee_phone'),
  nomineeLinkedin: text('nominee_linkedin'),
  nominatorName: text('nominator_name').notNull(),
  nominatorEmail: text('nominator_email').notNull(),
  nominatorPhone: text('nominator_phone'),
  nominatorRelation: text('nominator_relation').notNull(),
  impactSummary: text('impact_summary').notNull(),
  keyAchievements: text('key_achievements').notNull(),
  portraitUrl: text('portrait_url').notNull(),
  status: text('status').notNull().default('pending'),
  submittedByUid: text('submitted_by_uid'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const juryMembers = pgTable('jury_members', {
  id: serial('id').primaryKey(),
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  title: text('title').notNull(),
  organization: text('organization').notNull(),
  accessCodeHash: text('access_code_hash'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const juryScores = pgTable(
  'jury_scores',
  {
    id: serial('id').primaryKey(),
    nominationId: integer('nomination_id')
      .references(() => nominations.id, { onDelete: 'cascade' })
      .notNull(),
    jurorUid: text('juror_uid').notNull(),
    jurorEmail: text('juror_email').notNull(),
    jurorName: text('juror_name').notNull(),
    visionScore: integer('vision_score').notNull(),
    impactScore: integer('impact_score').notNull(),
    executionScore: integer('execution_score').notNull(),
    governanceScore: integer('governance_score').notNull(),
    // Null on evaluations recorded before this criterion existed.
    xFactorScore: integer('x_factor_score'),
    // A draft is visible only to its juror and never counts towards any average.
    isDraft: boolean('is_draft').notNull().default(false),
    weightedScoreX100: integer('weighted_score_x100').notNull(),
    comments: text('comments').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('jury_scores_nomination_juror_idx').on(
      table.nominationId,
      table.jurorUid,
    ),
  ],
);

export const publicVotes = pgTable(
  'public_votes',
  {
    id: serial('id').primaryKey(),
    categoryId: integer('category_id')
      .references(() => categories.id, { onDelete: 'cascade' })
      .notNull(),
    nominationId: integer('nomination_id')
      .references(() => nominations.id, { onDelete: 'cascade' })
      .notNull(),
    voterToken: text('voter_token').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('public_votes_category_voter_idx').on(
      table.categoryId,
      table.voterToken,
    ),
  ],
);

export const winnerInvites = pgTable('winner_invites', {
  id: serial('id').primaryKey(),
  nominationId: integer('nomination_id')
    .references(() => nominations.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  inviteCode: text('invite_code').notNull().unique(),
  honoreeName: text('honoree_name').notNull(),
  honoreeTitle: text('honoree_title').notNull(),
  honoreeOrg: text('honoree_org').notNull(),
  categoryName: text('category_name').notNull(),
  tableNumber: text('table_number').notNull().default('VIP Table 1'),
  rsvpStatus: text('rsvp_status').notNull().default('pending'),
  guestName: text('guest_name'),
  guestName2: text('guest_name_2'), // only for winners under 18
  dietaryNotes: text('dietary_notes'),
  specialRequests: text('special_requests'),
  respondedAt: timestamp('responded_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const nominationConsents = pgTable('nomination_consents', {
  id: serial('id').primaryKey(),
  nominationId: integer('nomination_id')
    .references(() => nominations.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  noticeVersion: text('notice_version').notNull(),
  consentText: text('consent_text').notNull(),
  sensitiveConsent: boolean('sensitive_consent').notNull().default(false),
  isMinor: boolean('is_minor').notNull().default(false),
  guardianName: text('guardian_name'),
  guardianEmail: text('guardian_email'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => 'bytea' });

export const nominationEvidence = pgTable('nomination_evidence', {
  id: serial('id').primaryKey(),
  nominationId: integer('nomination_id')
    .references(() => nominations.id, { onDelete: 'cascade' })
    .notNull(),
  kind: text('kind').notNull(), // 'file' or 'link'
  name: text('name').notNull(), // file name, or the web address of a link
  mime: text('mime'),
  size: integer('size').notNull().default(0),
  data: bytea('data'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});
