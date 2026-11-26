BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE public.user_interests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    user_id UUID NOT NULL,
    category_id UUID NOT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_user_interests_user
        FOREIGN KEY (user_id)
        REFERENCES public.users(id)
        ON DELETE CASCADE,

    CONSTRAINT fk_user_interests_category
        FOREIGN KEY (category_id)
        REFERENCES public.activity_categories(id)
        ON DELETE CASCADE,

    CONSTRAINT uq_user_interests_user_category
        UNIQUE (user_id, category_id)
);

CREATE INDEX idx_user_interests_category_id
    ON public.user_interests(category_id);

COMMENT ON TABLE public.user_interests IS
    'Stores the activity categories selected as interests by each user.';

COMMENT ON COLUMN public.user_interests.user_id IS
    'The user who selected the category.';

COMMENT ON COLUMN public.user_interests.category_id IS
    'The activity category selected by the user.';

COMMENT ON COLUMN public.user_interests.created_at IS
    'The date and time when the user selected this interest.';

COMMIT;