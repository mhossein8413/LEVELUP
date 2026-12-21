-- LEVEL UP Social Feed: posts, reactions and comments.
-- Requires 30_community.sql (friendships and community groups).
-- Run once against the project's PostgreSQL database.

BEGIN;

CREATE TABLE IF NOT EXISTS public.social_posts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    author_id UUID NOT NULL,
    content VARCHAR(1000) NOT NULL,
    post_type VARCHAR(20) NOT NULL DEFAULT 'progress',
    visibility VARCHAR(20) NOT NULL DEFAULT 'friends',
    group_id UUID,
    context_tags TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    metadata JSONB NOT NULL DEFAULT '{}'::JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    edited_at TIMESTAMPTZ,
    deleted_at TIMESTAMPTZ,

    CONSTRAINT fk_social_posts_author
        FOREIGN KEY (author_id) REFERENCES public.users(id) ON DELETE CASCADE,
    CONSTRAINT fk_social_posts_group
        FOREIGN KEY (group_id) REFERENCES public.community_groups(id) ON DELETE CASCADE,
    CONSTRAINT ck_social_posts_content
        CHECK (BTRIM(content) <> ''),
    CONSTRAINT ck_social_posts_type
        CHECK (post_type IN ('progress', 'achievement')),
    CONSTRAINT ck_social_posts_visibility
        CHECK (visibility IN ('public', 'friends', 'private', 'group')),
    CONSTRAINT ck_social_posts_group_visibility
        CHECK (
            (visibility = 'group' AND group_id IS NOT NULL)
            OR (visibility <> 'group' AND group_id IS NULL)
        ),
    CONSTRAINT ck_social_posts_context_tags
        CHECK (context_tags <@ ARRAY['goal', 'challenge', 'focus']::TEXT[]),
    CONSTRAINT ck_social_posts_metadata_object
        CHECK (JSONB_TYPEOF(metadata) = 'object')
);

CREATE INDEX IF NOT EXISTS idx_social_posts_author_created
    ON public.social_posts (author_id, created_at DESC, id DESC)
    WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_social_posts_visibility_created
    ON public.social_posts (visibility, created_at DESC, id DESC)
    WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_social_posts_group_created
    ON public.social_posts (group_id, created_at DESC, id DESC)
    WHERE deleted_at IS NULL AND visibility = 'group';

CREATE INDEX IF NOT EXISTS idx_social_posts_type_created
    ON public.social_posts (post_type, created_at DESC, id DESC)
    WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_social_posts_context_tags
    ON public.social_posts USING GIN (context_tags)
    WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS public.social_post_reactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    post_id UUID NOT NULL,
    user_id UUID NOT NULL,
    reaction_type VARCHAR(20) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_social_reactions_post
        FOREIGN KEY (post_id) REFERENCES public.social_posts(id) ON DELETE CASCADE,
    CONSTRAINT fk_social_reactions_user
        FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE,
    CONSTRAINT uq_social_reaction_user_post
        UNIQUE (post_id, user_id),
    CONSTRAINT ck_social_reaction_type
        CHECK (reaction_type IN ('cheer', 'inspiring', 'fire'))
);

CREATE INDEX IF NOT EXISTS idx_social_reactions_user_created
    ON public.social_post_reactions (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_social_reactions_post_type
    ON public.social_post_reactions (post_id, reaction_type);

CREATE TABLE IF NOT EXISTS public.social_post_comments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    post_id UUID NOT NULL,
    user_id UUID NOT NULL,
    parent_comment_id UUID,
    body VARCHAR(500) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at TIMESTAMPTZ,

    CONSTRAINT fk_social_comments_post
        FOREIGN KEY (post_id) REFERENCES public.social_posts(id) ON DELETE CASCADE,
    CONSTRAINT fk_social_comments_user
        FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE,
    CONSTRAINT fk_social_comments_parent
        FOREIGN KEY (parent_comment_id) REFERENCES public.social_post_comments(id) ON DELETE CASCADE,
    CONSTRAINT ck_social_comments_body
        CHECK (BTRIM(body) <> ''),
    CONSTRAINT ck_social_comments_not_self_parent
        CHECK (parent_comment_id IS NULL OR parent_comment_id <> id)
);

CREATE INDEX IF NOT EXISTS idx_social_comments_post_created
    ON public.social_post_comments (post_id, created_at ASC, id ASC)
    WHERE deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_social_comments_user_created
    ON public.social_post_comments (user_id, created_at DESC)
    WHERE deleted_at IS NULL;

COMMENT ON TABLE public.social_posts IS
    'User-created progress and system-shared achievement posts for the LEVEL UP social feed.';
COMMENT ON TABLE public.social_post_reactions IS
    'Stores one current reaction per user and post (cheer, inspiring or fire).';
COMMENT ON TABLE public.social_post_comments IS
    'Stores comments and replies on social feed posts; deleted comments are soft-deleted.';

COMMIT;
