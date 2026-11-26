
-- ==================================================
-- LEVEL UP DATABASE
-- TABLE 14: CHALLENGES
-- Description: Stores challenge information
-- DBMS: PostgreSQL
-- ==================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;


-- ==============================================
-- CREATE TABLE
-- ==============================================

CREATE TABLE public.challenges (

    -- Primary Key
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- Foreign Keys
    creator_id UUID NOT NULL,

    category_id UUID NOT NULL,

    -- Challenge Information
    title VARCHAR(200) NOT NULL,

    description TEXT,

    -- Visibility
    visibility VARCHAR(20) NOT NULL DEFAULT 'public',

    -- Competition Mode
    competition_mode VARCHAR(20) NOT NULL DEFAULT 'individual',

    -- Difficulty and Reward
    difficulty_level VARCHAR(20) NOT NULL DEFAULT 'medium',

    reward_xp INTEGER NOT NULL DEFAULT 0,

    -- Challenge Timeline
    start_at TIMESTAMPTZ NOT NULL,

    end_at TIMESTAMPTZ NOT NULL,

    join_deadline TIMESTAMPTZ NOT NULL,

    -- Participant Capacity
    max_participants INTEGER,

    -- Challenge Status
    status VARCHAR(20) NOT NULL DEFAULT 'draft',

    -- Scoring Algorithm Version
    scoring_version VARCHAR(30) NOT NULL DEFAULT 'v1',

    -- Creation Timestamp
    created_at TIMESTAMPTZ NOT NULL
        DEFAULT CURRENT_TIMESTAMP,


    -- ==========================================
    -- FOREIGN KEY CONSTRAINTS
    -- ==========================================

    CONSTRAINT fk_challenges_creator
        FOREIGN KEY (creator_id)
        REFERENCES public.users(id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_challenges_category
        FOREIGN KEY (category_id)
        REFERENCES public.activity_categories(id)
        ON DELETE RESTRICT,


    -- ==========================================
    -- CHECK CONSTRAINTS
    -- ==========================================

    CONSTRAINT chk_challenges_title
        CHECK (BTRIM(title) <> ''),

    CONSTRAINT chk_challenges_visibility
        CHECK (
            visibility IN (
                'public',
                'private',
                'invite_only'
            )
        ),

    CONSTRAINT chk_challenges_competition_mode
        CHECK (
            competition_mode IN (
                'individual',
                'team'
            )
        ),

    CONSTRAINT chk_challenges_difficulty
        CHECK (
            difficulty_level IN (
                'easy',
                'medium',
                'advanced',
                'challenging'
            )
        ),

    CONSTRAINT chk_challenges_reward_xp
        CHECK (reward_xp >= 0),

    CONSTRAINT chk_challenges_dates
        CHECK (
            end_at > start_at
            AND join_deadline <= start_at
        ),

    CONSTRAINT chk_challenges_max_participants
        CHECK (
            max_participants IS NULL
            OR max_participants > 0
        ),

    CONSTRAINT chk_challenges_status
        CHECK (
            status IN (
                'draft',
                'open',
                'active',
                'completed',
                'cancelled'
            )
        ),

    CONSTRAINT chk_challenges_scoring_version
        CHECK (BTRIM(scoring_version) <> '')

);


-- ==============================================
-- INDEXES
-- ==============================================

CREATE INDEX idx_challenges_creator_id
    ON public.challenges(creator_id);

CREATE INDEX idx_challenges_category_status
    ON public.challenges(category_id, status);

CREATE INDEX idx_challenges_status_start
    ON public.challenges(status, start_at);


-- ==============================================
-- TABLE COMMENTS
-- ==============================================

COMMENT ON TABLE public.challenges IS
'Stores challenges created by users in LEVEL UP';

COMMENT ON COLUMN public.challenges.visibility IS
'Challenge visibility: public, private or invite_only';

COMMENT ON COLUMN public.challenges.competition_mode IS
'Competition format: individual or team';

COMMENT ON COLUMN public.challenges.difficulty_level IS
'Challenge difficulty level';

COMMENT ON COLUMN public.challenges.reward_xp IS
'Experience points awarded for the challenge';

COMMENT ON COLUMN public.challenges.scoring_version IS
'Version of the scoring algorithm used by the challenge';

COMMENT ON COLUMN public.challenges.max_participants IS
'Maximum participant capacity; NULL means unlimited';


COMMIT;
