BEGIN;

-- =====================================================
-- Table 11: activity_records
-- =====================================================

CREATE TABLE public.activity_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    user_id UUID NOT NULL,
    habit_id UUID,
    activity_type_id UUID NOT NULL,

    title VARCHAR(150) NOT NULL,

    start_at TIMESTAMPTZ,
    end_at TIMESTAMPTZ,

    duration_seconds INTEGER,
    quantity NUMERIC(12, 2),
    unit VARCHAR(30),

    outcome VARCHAR(20) NOT NULL DEFAULT 'neutral',

    source VARCHAR(20) NOT NULL DEFAULT 'manual',

    status VARCHAR(20) NOT NULL DEFAULT 'completed',

    verification_status VARCHAR(20) NOT NULL DEFAULT 'pending',

    note TEXT,

    local_date DATE NOT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    -- Foreign Keys
    CONSTRAINT fk_activity_records_user
        FOREIGN KEY (user_id)
        REFERENCES public.users(id)
        ON DELETE CASCADE,

    CONSTRAINT fk_activity_records_habit
        FOREIGN KEY (habit_id)
        REFERENCES public.habits(id)
        ON DELETE CASCADE,

    CONSTRAINT fk_activity_records_activity_type
        FOREIGN KEY (activity_type_id)
        REFERENCES public.activity_types(id)
        ON DELETE RESTRICT,

    -- Title must not be empty
    CONSTRAINT ck_activity_records_title
        CHECK (BTRIM(title) <> ''),

    -- Duration must be zero or positive
    CONSTRAINT ck_activity_records_duration
        CHECK (duration_seconds IS NULL OR duration_seconds >= 0),

    -- Quantity must be zero or positive
    CONSTRAINT ck_activity_records_quantity
        CHECK (quantity IS NULL OR quantity >= 0),

    -- Unit must not be blank when provided
    CONSTRAINT ck_activity_records_unit
        CHECK (unit IS NULL OR BTRIM(unit) <> ''),

    -- Quantity and unit must either both exist or both be NULL
    CONSTRAINT ck_activity_records_quantity_unit
        CHECK (
            (quantity IS NULL AND unit IS NULL)
            OR
            (quantity IS NOT NULL AND unit IS NOT NULL)
        ),

    -- End time cannot exist without start time
    -- End time must not be earlier than start time
    CONSTRAINT ck_activity_records_time_range
        CHECK (
            end_at IS NULL
            OR (
                start_at IS NOT NULL
                AND end_at >= start_at
            )
        ),

    -- Allowed outcomes
    CONSTRAINT ck_activity_records_outcome
        CHECK (
            outcome IN (
                'success',
                'partial',
                'failure',
                'neutral'
            )
        ),

    -- Allowed sources
    CONSTRAINT ck_activity_records_source
        CHECK (
            source IN (
                'manual',
                'timer',
                'imported'
            )
        ),

    -- Allowed statuses
    CONSTRAINT ck_activity_records_status
        CHECK (
            status IN (
                'in_progress',
                'completed',
                'cancelled'
            )
        ),

    -- Allowed verification statuses
    CONSTRAINT ck_activity_records_verification
        CHECK (
            verification_status IN (
                'pending',
                'approved',
                'rejected'
            )
        ),

    -- Timer records must have a start time
    CONSTRAINT ck_activity_records_timer_start
        CHECK (
            source <> 'timer'
            OR start_at IS NOT NULL
        ),

    -- Completed timer records must have an end time
    CONSTRAINT ck_activity_records_timer_end
        CHECK (
            source <> 'timer'
            OR status <> 'completed'
            OR end_at IS NOT NULL
        ),

    -- An activity still in progress cannot have an end time
    CONSTRAINT ck_activity_records_in_progress
        CHECK (
            status <> 'in_progress'
            OR end_at IS NULL
        )
);


-- =====================================================
-- Indexes
-- =====================================================

-- Find a user's activities by date
CREATE INDEX idx_activity_records_user_local_date
    ON public.activity_records (user_id, local_date DESC);

-- Find activities related to a specific habit
CREATE INDEX idx_activity_records_habit_local_date
    ON public.activity_records (habit_id, local_date DESC)
    WHERE habit_id IS NOT NULL;

-- Find activities by activity type
CREATE INDEX idx_activity_records_activity_type
    ON public.activity_records (activity_type_id);

-- Find records waiting for verification
CREATE INDEX idx_activity_records_pending
    ON public.activity_records (created_at)
    WHERE verification_status = 'pending';


-- =====================================================
-- Trigger Function: Validate Activity Record
-- =====================================================

CREATE OR REPLACE FUNCTION public.validate_activity_record()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_habit_user_id UUID;
    v_habit_activity_type_id UUID;
    v_tracking_mode VARCHAR(20);
BEGIN

    -- Get the tracking mode of the selected activity type
    SELECT atp.tracking_mode
    INTO v_tracking_mode
    FROM public.activity_types AS atp
    WHERE atp.id = NEW.activity_type_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION
            'The selected activity type does not exist.';
    END IF;


    -- If the record is connected to a habit,
    -- make sure that habit belongs to the same user
    -- and has the same activity type.

    IF NEW.habit_id IS NOT NULL THEN

        SELECT h.user_id, h.activity_type_id
        INTO v_habit_user_id, v_habit_activity_type_id
        FROM public.habits AS h
        WHERE h.id = NEW.habit_id;

        IF NOT FOUND THEN
            RAISE EXCEPTION
                'The selected habit does not exist.';
        END IF;

        IF v_habit_user_id <> NEW.user_id THEN
            RAISE EXCEPTION
                'The selected habit does not belong to this user.';
        END IF;

        IF v_habit_activity_type_id <> NEW.activity_type_id THEN
            RAISE EXCEPTION
                'The activity type must match the habit activity type.';
        END IF;

    END IF;


    -- Validate recorded values according to tracking_mode

    IF v_tracking_mode = 'duration' THEN

        IF NEW.duration_seconds IS NULL THEN
            RAISE EXCEPTION
                'Duration-based activities require duration_seconds.';
        END IF;

        IF NEW.quantity IS NOT NULL OR NEW.unit IS NOT NULL THEN
            RAISE EXCEPTION
                'Duration-based activities cannot use quantity or unit.';
        END IF;


    ELSIF v_tracking_mode IN ('count', 'quantity') THEN

        IF NEW.quantity IS NULL OR NEW.unit IS NULL THEN
            RAISE EXCEPTION
                'Count and quantity activities require quantity and unit.';
        END IF;

        IF NEW.duration_seconds IS NOT NULL THEN
            RAISE EXCEPTION
                'Count and quantity activities cannot use duration_seconds.';
        END IF;


    ELSIF v_tracking_mode = 'boolean' THEN

        IF NEW.duration_seconds IS NOT NULL
           OR NEW.quantity IS NOT NULL
           OR NEW.unit IS NOT NULL THEN

            RAISE EXCEPTION
                'Boolean activities cannot use duration, quantity or unit.';

        END IF;

    ELSE

        RAISE EXCEPTION
            'Unsupported activity tracking mode: %',
            v_tracking_mode;

    END IF;


    -- Timer can only be used for duration-based activities
    IF NEW.source = 'timer' AND v_tracking_mode <> 'duration' THEN
        RAISE EXCEPTION
            'Timer source is only supported for duration-based activities.';
    END IF;


    RETURN NEW;

END;
$$;


-- =====================================================
-- Trigger
-- =====================================================

CREATE TRIGGER trg_validate_activity_record
BEFORE INSERT OR UPDATE OF
    user_id,
    habit_id,
    activity_type_id,
    duration_seconds,
    quantity,
    unit,
    source
ON public.activity_records
FOR EACH ROW
EXECUTE FUNCTION public.validate_activity_record();


-- =====================================================
-- Column Comments
-- =====================================================

COMMENT ON TABLE public.activity_records IS
    'Stores activities performed and recorded by users.';

COMMENT ON COLUMN public.activity_records.duration_seconds IS
    'Duration of the activity in seconds.';

COMMENT ON COLUMN public.activity_records.quantity IS
    'Numeric amount of the recorded activity. Zero is allowed.';

COMMENT ON COLUMN public.activity_records.unit IS
    'Unit associated with the recorded quantity.';

COMMENT ON COLUMN public.activity_records.outcome IS
    'Result of the activity: success, partial, failure or neutral.';

COMMENT ON COLUMN public.activity_records.source IS
    'How the activity was recorded: manual, timer or imported.';

COMMENT ON COLUMN public.activity_records.status IS
    'Activity state: in_progress, completed or cancelled.';

COMMENT ON COLUMN public.activity_records.verification_status IS
    'Verification state: pending, approved or rejected.';

COMMENT ON COLUMN public.activity_records.local_date IS
    'Calendar date of the activity in the user timezone.';

COMMENT ON COLUMN public.activity_records.start_at IS
    'Activity start timestamp. Stored as an absolute time using TIMESTAMPTZ.';

COMMENT ON COLUMN public.activity_records.end_at IS
    'Activity end timestamp. Stored as an absolute time using TIMESTAMPTZ.';


COMMIT;