-- LEVEL UP Community: friends, public/private groups and online presence.
-- Run this script once against the LEVEL UP PostgreSQL database.
-- The application continues to use parameterized raw SQL; no Django ORM
-- migrations are required for these manually-managed tables.

BEGIN;

CREATE TABLE IF NOT EXISTS public.friendships (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_low_id UUID NOT NULL,
    user_high_id UUID NOT NULL,
    requested_by_id UUID NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'pending',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    responded_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_friendships_user_low
        FOREIGN KEY (user_low_id) REFERENCES public.users(id) ON DELETE CASCADE,
    CONSTRAINT fk_friendships_user_high
        FOREIGN KEY (user_high_id) REFERENCES public.users(id) ON DELETE CASCADE,
    CONSTRAINT fk_friendships_requested_by
        FOREIGN KEY (requested_by_id) REFERENCES public.users(id) ON DELETE CASCADE,
    CONSTRAINT ck_friendships_order
        CHECK (user_low_id < user_high_id),
    CONSTRAINT ck_friendships_requester_pair
        CHECK (requested_by_id IN (user_low_id, user_high_id)),
    CONSTRAINT ck_friendships_status
        CHECK (status IN ('pending', 'accepted', 'rejected', 'cancelled')),
    CONSTRAINT ck_friendships_response_time
        CHECK (responded_at IS NULL OR responded_at >= created_at)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_friendships_user_pair
    ON public.friendships (user_low_id, user_high_id);

CREATE INDEX IF NOT EXISTS idx_friendships_low_status_created
    ON public.friendships (user_low_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_friendships_high_status_created
    ON public.friendships (user_high_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS public.community_groups (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    creator_id UUID NOT NULL,
    name VARCHAR(100) NOT NULL,
    description VARCHAR(1000) NOT NULL DEFAULT '',
    category VARCHAR(20) NOT NULL DEFAULT 'other',
    visibility VARCHAR(20) NOT NULL DEFAULT 'public',
    max_members INTEGER,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_community_groups_creator
        FOREIGN KEY (creator_id) REFERENCES public.users(id) ON DELETE CASCADE,
    CONSTRAINT ck_community_groups_name
        CHECK (BTRIM(name) <> ''),
    CONSTRAINT ck_community_groups_category
        CHECK (category IN ('study', 'fitness', 'personal', 'technology', 'other')),
    CONSTRAINT ck_community_groups_visibility
        CHECK (visibility IN ('public', 'private')),
    CONSTRAINT ck_community_groups_max_members
        CHECK (max_members IS NULL OR max_members BETWEEN 2 AND 500)
);

CREATE INDEX IF NOT EXISTS idx_community_groups_public_category_created
    ON public.community_groups (category, created_at DESC)
    WHERE is_active = TRUE AND visibility = 'public';

CREATE INDEX IF NOT EXISTS idx_community_groups_creator_created
    ON public.community_groups (creator_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.community_group_memberships (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_id UUID NOT NULL,
    user_id UUID NOT NULL,
    role VARCHAR(20) NOT NULL DEFAULT 'member',
    status VARCHAR(20) NOT NULL DEFAULT 'active',
    invited_by_user_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    responded_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_community_memberships_group
        FOREIGN KEY (group_id) REFERENCES public.community_groups(id) ON DELETE CASCADE,
    CONSTRAINT fk_community_memberships_user
        FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE,
    CONSTRAINT fk_community_memberships_inviter
        FOREIGN KEY (invited_by_user_id) REFERENCES public.users(id) ON DELETE SET NULL,
    CONSTRAINT uq_community_group_user
        UNIQUE (group_id, user_id),
    CONSTRAINT ck_community_membership_role
        CHECK (role IN ('owner', 'admin', 'member')),
    CONSTRAINT ck_community_membership_status
        CHECK (status IN ('active', 'requested', 'invited', 'rejected', 'left')),
    CONSTRAINT ck_community_membership_owner_active
        CHECK (role <> 'owner' OR status = 'active')
);

CREATE INDEX IF NOT EXISTS idx_community_memberships_user_status_created
    ON public.community_group_memberships (user_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_community_memberships_group_status_role
    ON public.community_group_memberships (group_id, status, role);

CREATE INDEX IF NOT EXISTS idx_community_memberships_invites
    ON public.community_group_memberships (user_id, created_at DESC)
    WHERE status = 'invited';

CREATE TABLE IF NOT EXISTS public.community_user_presence (
    user_id UUID PRIMARY KEY,
    last_seen_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_community_presence_user
        FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_community_presence_last_seen
    ON public.community_user_presence (last_seen_at DESC);

COMMENT ON TABLE public.friendships IS
    'Stores pending and accepted friend relationships between LEVEL UP users.';
COMMENT ON TABLE public.community_groups IS
    'Stores user-created public and private community groups.';
COMMENT ON TABLE public.community_group_memberships IS
    'Stores active memberships, join requests and invitations for community groups.';
COMMENT ON TABLE public.community_user_presence IS
    'Stores the most recent authenticated heartbeat for online presence indicators.';

COMMIT;
