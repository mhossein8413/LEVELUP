-- LEVEL UP: persistent community-group chat messages.
-- Run after database/30_community.sql and phase-1 realtime auth migration.

BEGIN;

ALTER TABLE public.community_group_memberships
    ADD COLUMN IF NOT EXISTS last_read_at TIMESTAMPTZ NULL;

CREATE TABLE IF NOT EXISTS public.community_group_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_id UUID NOT NULL,
    sender_id UUID NOT NULL,
    body VARCHAR(2000) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMPTZ NULL,

    CONSTRAINT fk_community_group_messages_group
        FOREIGN KEY (group_id)
        REFERENCES public.community_groups(id)
        ON DELETE CASCADE,
    CONSTRAINT fk_community_group_messages_sender
        FOREIGN KEY (sender_id)
        REFERENCES public.users(id)
        ON DELETE CASCADE,
    CONSTRAINT ck_community_group_messages_body
        CHECK (BTRIM(body) <> '')
);

CREATE INDEX IF NOT EXISTS idx_community_group_messages_history
    ON public.community_group_messages (group_id, created_at DESC, id DESC)
    WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_community_group_messages_sender
    ON public.community_group_messages (sender_id, created_at DESC);

COMMENT ON TABLE public.community_group_messages IS
    'Persistent text messages sent by active members in LEVEL UP community groups.';

COMMENT ON COLUMN public.community_group_messages.deleted_at IS
    'Soft-delete timestamp; deleted messages are omitted from REST history.';

COMMIT;
