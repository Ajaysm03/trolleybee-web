-- TrolleyBee application tables (Neon Postgres).
--
-- Better Auth creates and owns its own tables ("user", "session", "account",
-- "verification"). Everything below is TrolleyBee's own data and refers to
-- Better Auth's "user"(id), which is a TEXT id.
--
-- This file is safe to run more than once: `npm run db:migrate` applies it.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ── Profiles: app settings for each signed-in user ─────────────────────────
CREATE TABLE IF NOT EXISTS profiles (
  user_id           text PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE,
  language          text NOT NULL DEFAULT 'en'
                    CHECK (language IN ('en','ml','ta','te','kn','hi')),
  theme_preference  text NOT NULL DEFAULT 'system'
                    CHECK (theme_preference IN ('light','dark','system')),
  avatar            text,            -- uploaded avatar as a small data: URL (overrides "user".image)
  active_family_id  uuid,            -- FK added below, after families exists
  last_active_at    timestamptz NOT NULL DEFAULT now(),
  created_at        timestamptz NOT NULL DEFAULT now()
);

-- ── Families ───────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS families (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name         text NOT NULL,
  invite_code  text NOT NULL UNIQUE,
  currency     text NOT NULL DEFAULT 'INR',
  created_by   text REFERENCES "user"(id) ON DELETE SET NULL,
  created_at   timestamptz NOT NULL DEFAULT now()
);

DO $$ BEGIN
  ALTER TABLE profiles
    ADD CONSTRAINT profiles_active_family_fk
    FOREIGN KEY (active_family_id) REFERENCES families(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Role is stored PER FAMILY (a user can be admin of one family and member of another).
CREATE TABLE IF NOT EXISTS family_members (
  family_id  uuid NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  user_id    text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  role       text NOT NULL DEFAULT 'member' CHECK (role IN ('admin','member')),
  joined_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (family_id, user_id)
);
CREATE INDEX IF NOT EXISTS family_members_user_idx ON family_members(user_id);

-- People who left or were removed, kept so old items/activity still show a name.
CREATE TABLE IF NOT EXISTS former_members (
  family_id   uuid NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  user_id     text NOT NULL,
  name        text NOT NULL,
  email       text,
  avatar      text,
  left_at     timestamptz NOT NULL DEFAULT now(),
  anonymized  boolean NOT NULL DEFAULT false,
  PRIMARY KEY (family_id, user_id)
);

CREATE TABLE IF NOT EXISTS family_budgets (
  family_id   uuid PRIMARY KEY REFERENCES families(id) ON DELETE CASCADE,
  amount      numeric(12,2),
  updated_by  text REFERENCES "user"(id) ON DELETE SET NULL,
  updated_at  timestamptz NOT NULL DEFAULT now()
);

-- ── Lists and items ────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS grocery_lists (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_group_id  uuid NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  name             text NOT NULL,
  icon             text NOT NULL DEFAULT '🛒',
  is_archived      boolean NOT NULL DEFAULT false,
  created_by       text REFERENCES "user"(id) ON DELETE SET NULL,
  created_by_name  text,
  -- Empty array = visible to every family member; otherwise only these user ids.
  member_ids       text[] NOT NULL DEFAULT '{}',
  budget           numeric(12,2),
  item_order       uuid[] NOT NULL DEFAULT '{}',   -- custom sort order
  updated_at       timestamptz NOT NULL DEFAULT now(),
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS grocery_lists_family_idx ON grocery_lists(family_group_id);

CREATE TABLE IF NOT EXISTS grocery_items (
  id                         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  list_id                    uuid NOT NULL REFERENCES grocery_lists(id) ON DELETE CASCADE,
  canonical_name             text NOT NULL DEFAULT '',
  display_name               text NOT NULL DEFAULT '',
  display_name_translations  jsonb,
  quantity                   numeric(10,3) NOT NULL DEFAULT 1,
  unit                       text NOT NULL DEFAULT 'pieces',
  category                   text NOT NULL DEFAULT 'other',
  brand                      text,
  -- price is the LINE TOTAL for this item (what you pay for the whole quantity).
  price                      numeric(12,2),
  notes                      text,
  is_purchased               boolean NOT NULL DEFAULT false,
  created_by                 text,
  created_by_name            text,
  purchased_by               text,
  purchased_by_name          text,
  purchased_at               timestamptz,
  expires_at                 timestamptz,
  updated_at                 timestamptz NOT NULL DEFAULT now(),
  created_at                 timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS grocery_items_list_idx ON grocery_items(list_id);
CREATE INDEX IF NOT EXISTS grocery_items_purchased_idx ON grocery_items(list_id, is_purchased, purchased_at);

-- ── Receipts ───────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS receipts (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_group_id  uuid NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  user_id          text,
  user_name        text NOT NULL DEFAULT 'Unknown',
  store_name       text NOT NULL DEFAULT 'Unknown Store',
  receipt_date     date,
  items            jsonb NOT NULL DEFAULT '[]',
  total            numeric(12,2),
  item_count       int NOT NULL DEFAULT 0,
  list_id          uuid REFERENCES grocery_lists(id) ON DELETE SET NULL,
  list_name        text,
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS receipts_family_idx ON receipts(family_group_id, created_at DESC);

-- ── Activity feed ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS activity (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_group_id  uuid NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  type             text NOT NULL,          -- item_added | item_purchased | item_deleted | list_created
  item_name        text,
  list_id          uuid,
  list_name        text,
  user_id          text,
  user_name        text,
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS activity_family_idx ON activity(family_group_id, created_at DESC);

-- ── AI helpers ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS ai_cache (
  key         text PRIMARY KEY,
  data        jsonb NOT NULL,
  expires_at  timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS ai_quota (
  family_group_id  uuid NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  day              date NOT NULL,
  count            int NOT NULL DEFAULT 0,
  PRIMARY KEY (family_group_id, day)
);

-- Store-specific aisle order learned from shopping sessions.
CREATE TABLE IF NOT EXISTS aisle_order (
  family_group_id  uuid NOT NULL REFERENCES families(id) ON DELETE CASCADE,
  store_key        text NOT NULL,
  data             jsonb NOT NULL DEFAULT '{}',   -- { canonical_name: [positions...] }
  updated_at       timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (family_group_id, store_key)
);
