
-- =========================================================
-- Table 13: notifications
-- Description: Stores notifications received by users.
-- =========================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE public.notifications (
    id UUID NOT NULL DEFAULT gen_random_uuid(),

    user_id UUID NOT NULL,

    type VARCHAR(50) NOT NULL,

    title VARCHAR(200) NOT NULL,

    body TEXT NOT NULL,

    payload JSONB NOT NULL DEFAULT '{}'::jsonb,

    read_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    -- Primary Key
    CONSTRAINT pk_notifications
        PRIMARY KEY (id),

    -- Foreign Key
    CONSTRAINT fk_notifications_user
        FOREIGN KEY (user_id)
        REFERENCES public.users(id)
        ON DELETE CASCADE,

    -- Validation Constraints
    CONSTRAINT chk_notifications_type_not_empty
        CHECK (BTRIM(type) <> ''),

    CONSTRAINT chk_notifications_title_not_empty
        CHECK (BTRIM(title) <> ''),

    CONSTRAINT chk_notifications_body_not_empty
        CHECK (BTRIM(body) <> ''),

    CONSTRAINT chk_notifications_payload_object
        CHECK (jsonb_typeof(payload) = 'object'),

    CONSTRAINT chk_notifications_read_at
        CHECK (read_at IS NULL OR read_at >= created_at)
);


-- =========================================================
-- Indexes
-- =========================================================

-- Speeds up retrieving a user's notifications,
-- ordered from newest to oldest.
CREATE INDEX idx_notifications_user_created
    ON public.notifications (user_id, created_at DESC);


-- Speeds up retrieving only unread notifications.
CREATE INDEX idx_notifications_unread
    ON public.notifications (user_id, created_at DESC)
    WHERE read_at IS NULL;


-- =========================================================
-- Comments
-- =========================================================

COMMENT ON TABLE public.notifications
    IS 'Stores notifications received by users.';

COMMENT ON COLUMN public.notifications.payload
    IS 'Additional notification data stored as a JSON object.';

COMMENT ON COLUMN public.notifications.read_at
    IS 'Timestamp indicating when the user read the notification.';
