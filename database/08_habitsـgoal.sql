
BEGIN;

-- برای تولید UUID
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- برای پشتیبانی از قید EXCLUDE روی UUID و VARCHAR
CREATE EXTENSION IF NOT EXISTS btree_gist;


-- =========================================
-- Table 08: habit_goals
-- =========================================

CREATE TABLE public.habit_goals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    habit_id UUID NOT NULL,

    period_type VARCHAR(20) NOT NULL,

    target_value NUMERIC(12,2) NOT NULL,

    unit VARCHAR(30),

    valid_from DATE NOT NULL,

    valid_to DATE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    -- ارتباط با جدول habits
    CONSTRAINT fk_habit_goals_habit
        FOREIGN KEY (habit_id)
        REFERENCES public.habits(id)
        ON DELETE CASCADE,

    -- انواع دوره مجاز
    CONSTRAINT chk_habit_goals_period_type
        CHECK (period_type IN ('daily', 'weekly', 'monthly')),

    -- مقدار هدف نباید منفی باشد
    CONSTRAINT chk_habit_goals_target_value
        CHECK (target_value >= 0),

    -- واحد نباید رشته خالی یا فقط فاصله باشد
    CONSTRAINT chk_habit_goals_unit
        CHECK (unit IS NULL OR BTRIM(unit) <> ''),

    -- تاریخ پایان نمی‌تواند قبل از تاریخ شروع باشد
    CONSTRAINT chk_habit_goals_valid_dates
        CHECK (valid_to IS NULL OR valid_to >= valid_from),

    -- جلوگیری از هم‌پوشانی نسخه‌های یک هدف
    CONSTRAINT ex_habit_goals_no_overlap
        EXCLUDE USING gist (
            habit_id WITH =,
            period_type WITH =,
            (daterange(valid_from, valid_to, '[]')) WITH &&
        )
);


-- =========================================
-- Index
-- =========================================

CREATE INDEX idx_habit_goals_habit_id
    ON public.habit_goals(habit_id);


-- =========================================
-- Validation: unit based on tracking_mode
-- =========================================

CREATE OR REPLACE FUNCTION public.validate_habit_goal_unit()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_tracking_mode VARCHAR(20);
BEGIN
    SELECT at.tracking_mode
    INTO v_tracking_mode
    FROM public.habits h
    JOIN public.activity_types at
        ON at.id = h.activity_type_id
    WHERE h.id = NEW.habit_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION
            'Habit % does not exist or has no valid activity type.',
            NEW.habit_id;
    END IF;

    -- برای فعالیت Boolean واحد باید NULL باشد
    IF v_tracking_mode = 'boolean' THEN

        IF NEW.unit IS NOT NULL THEN
            RAISE EXCEPTION
                'Boolean activities must not have a unit.';
        END IF;

    -- برای سایر انواع فعالیت، واحد اجباری است
    ELSE

        IF NEW.unit IS NULL OR BTRIM(NEW.unit) = '' THEN
            RAISE EXCEPTION
                'A unit is required for non-boolean activities.';
        END IF;

    END IF;

    RETURN NEW;
END;
$$;


CREATE TRIGGER trg_habit_goals_validate_unit
BEFORE INSERT OR UPDATE OF habit_id, unit
ON public.habit_goals
FOR EACH ROW
EXECUTE FUNCTION public.validate_habit_goal_unit();


-- =========================================
-- Prevent changing activity type after goals exist
-- =========================================

CREATE OR REPLACE FUNCTION public.prevent_habit_activity_type_change_with_goals()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF NEW.activity_type_id IS DISTINCT FROM OLD.activity_type_id
       AND EXISTS (
           SELECT 1
           FROM public.habit_goals
           WHERE habit_id = OLD.id
       )
    THEN
        RAISE EXCEPTION
            'Activity type cannot be changed after goals have been created for this habit.';
    END IF;

    RETURN NEW;
END;
$$;


CREATE TRIGGER trg_habits_prevent_activity_type_change
BEFORE UPDATE OF activity_type_id
ON public.habits
FOR EACH ROW
EXECUTE FUNCTION public.prevent_habit_activity_type_change_with_goals();


-- =========================================
-- Comments
-- =========================================

COMMENT ON TABLE public.habit_goals IS
'Stores versioned goals for habits across daily, weekly, and monthly periods.';

COMMENT ON COLUMN public.habit_goals.period_type IS
'Goal period: daily, weekly, or monthly.';

COMMENT ON COLUMN public.habit_goals.target_value IS
'Target amount for the selected period.';

COMMENT ON COLUMN public.habit_goals.unit IS
'Measurement unit. NULL for boolean activity types and required otherwise.';

COMMENT ON COLUMN public.habit_goals.valid_from IS
'Date from which this goal version becomes valid.';

COMMENT ON COLUMN public.habit_goals.valid_to IS
'Last valid date of this goal version. NULL means no scheduled end date.';

COMMENT ON COLUMN public.habit_goals.created_at IS
'Timestamp when this goal version was created.';


COMMIT;
