
-- ============================================
-- File: 15_challenge_participants.sql
-- Table: challenge_participants
-- Project: LEVEL UP
-- ============================================

BEGIN;

-- --------------------------------------------
-- 1. Restrict challenges to individual mode
-- --------------------------------------------

ALTER TABLE public.challenges
DROP CONSTRAINT IF EXISTS chk_challenges_competition_mode;

ALTER TABLE public.challenges
ADD CONSTRAINT chk_challenges_competition_mode
CHECK (competition_mode = 'individual');


-- --------------------------------------------
-- 2. Create challenge_participants table
-- --------------------------------------------

CREATE TABLE public.challenge_participants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    challenge_id UUID NOT NULL,
    user_id UUID NOT NULL,

    status VARCHAR(20) NOT NULL,

    joined_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,

    -- Foreign Keys
    CONSTRAINT fk_challenge_participants_challenge
        FOREIGN KEY (challenge_id)
        REFERENCES public.challenges(id)
        ON DELETE CASCADE,

    CONSTRAINT fk_challenge_participants_user
        FOREIGN KEY (user_id)
        REFERENCES public.users(id)
        ON DELETE CASCADE,

    -- A user can have only one record per challenge
    CONSTRAINT uq_challenge_participants_challenge_user
        UNIQUE (challenge_id, user_id),

    -- Allowed participant statuses
    CONSTRAINT chk_challenge_participants_status
        CHECK (
            status IN (
                'invited',
                'active',
                'left',
                'disqualified',
                'completed'
            )
        ),

    -- Invited participants have not joined yet
    CONSTRAINT chk_challenge_participants_joined_at
        CHECK (
            (status = 'invited' AND joined_at IS NULL)
            OR
            (status <> 'invited' AND joined_at IS NOT NULL)
        ),

    -- Only completed participants can have completed_at
    CONSTRAINT chk_challenge_participants_completed_at
        CHECK (
            (status = 'completed' AND completed_at IS NOT NULL)
            OR
            (status <> 'completed' AND completed_at IS NULL)
        ),

    -- Completion time cannot be earlier than joining time
    CONSTRAINT chk_challenge_participants_completion_order
        CHECK (
            completed_at IS NULL
            OR (
                joined_at IS NOT NULL
                AND completed_at >= joined_at
            )
        )
);


-- --------------------------------------------
-- 3. Indexes
-- --------------------------------------------

-- Find all challenges in which a user participates
CREATE INDEX idx_challenge_participants_user_id
ON public.challenge_participants(user_id);

-- Find participants of a challenge by their status
CREATE INDEX idx_challenge_participants_challenge_status
ON public.challenge_participants(challenge_id, status);


-- --------------------------------------------
-- 4. Documentation
-- --------------------------------------------

COMMENT ON TABLE public.challenge_participants IS
'Stores user participation records in individual challenges.';

COMMENT ON COLUMN public.challenge_participants.status IS
'Participant status: invited, active, left, disqualified, completed.';

COMMENT ON COLUMN public.challenge_participants.joined_at IS
'Timestamp when the user accepted the invitation and joined the challenge.';

COMMENT ON COLUMN public.challenge_participants.completed_at IS
'Timestamp when the participant completed the challenge.';


COMMIT;
