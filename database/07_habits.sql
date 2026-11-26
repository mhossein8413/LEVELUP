-- ============================================
-- Table 07: habits
-- Description: Stores user habits and goals
-- ============================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE public.habits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    user_id UUID NOT NULL,
    activity_type_id UUID NOT NULL,

    title VARCHAR(150) NOT NULL,
    description TEXT,

    goal_direction VARCHAR(20) NOT NULL DEFAULT 'increase',

    visibility VARCHAR(20) NOT NULL DEFAULT 'private',

    start_date DATE NOT NULL,
    end_date DATE,

    status VARCHAR(20) NOT NULL DEFAULT 'active',

    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    -- Foreign keys
    CONSTRAINT fk_habits_user
        FOREIGN KEY (user_id)
        REFERENCES public.users(id)
        ON DELETE CASCADE,

    CONSTRAINT fk_habits_activity_type
        FOREIGN KEY (activity_type_id)
        REFERENCES public.activity_types(id)
        ON DELETE RESTRICT,

    -- Check constraints
    CONSTRAINT chk_habits_title_not_empty
        CHECK (LENGTH(BTRIM(title)) > 0),

    CONSTRAINT chk_habits_goal_direction
        CHECK (goal_direction IN (
            'increase',
            'decrease',
            'avoid',
            'maintain'
        )),

    CONSTRAINT chk_habits_visibility
        CHECK (visibility IN (
            'private',
            'friends',
            'public'
        )),

    CONSTRAINT chk_habits_status
        CHECK (status IN (
            'active',
            'paused',
            'completed',
            'cancelled'
        )),

    CONSTRAINT chk_habits_date_range
        CHECK (end_date IS NULL OR end_date >= start_date)
);


-- ============================================
-- Indexes
-- ============================================

CREATE INDEX idx_habits_user_status
    ON public.habits(user_id, status);

CREATE INDEX idx_habits_activity_type_id
    ON public.habits(activity_type_id);


-- ============================================
-- Automatically update updated_at
-- ============================================

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_habits_updated_at
    ON public.habits;

CREATE TRIGGER trg_habits_updated_at
BEFORE UPDATE ON public.habits
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();


-- ============================================
-- Table and column comments
-- ============================================

COMMENT ON TABLE public.habits IS
'Stores habits created by users.';

COMMENT ON COLUMN public.habits.activity_type_id IS
'References the activity type associated with this habit.';

COMMENT ON COLUMN public.habits.goal_direction IS
'Defines whether the user wants to increase, decrease, avoid, or maintain an activity.';

COMMENT ON COLUMN public.habits.visibility IS
'Controls who can see this habit: private, friends, or public.';

COMMENT ON COLUMN public.habits.status IS
'Current state of the habit: active, paused, completed, or cancelled.';