BEGIN;

CREATE TABLE public.habit_schedules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    habit_id UUID NOT NULL,

    weekday SMALLINT NOT NULL,

    start_time TIME NOT NULL,

    end_time TIME,

    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    CONSTRAINT fk_habit_schedules_habit
        FOREIGN KEY (habit_id)
        REFERENCES public.habits(id)
        ON DELETE CASCADE,

    CONSTRAINT chk_habit_schedules_weekday
        CHECK (weekday BETWEEN 0 AND 6),

    CONSTRAINT chk_habit_schedules_time
        CHECK (
            end_time IS NULL
            OR end_time <> start_time
        )
);

CREATE INDEX idx_habit_schedules_habit_weekday
    ON public.habit_schedules (habit_id, weekday);


COMMENT ON TABLE public.habit_schedules IS
    'Weekly schedules defined for user habits';

COMMENT ON COLUMN public.habit_schedules.weekday IS
    'Day of week: 0=Saturday, 1=Sunday, 2=Monday, 3=Tuesday, 4=Wednesday, 5=Thursday, 6=Friday';

COMMENT ON COLUMN public.habit_schedules.start_time IS
    'Expected schedule start time in the user local timezone';

COMMENT ON COLUMN public.habit_schedules.end_time IS
    'Expected schedule end time; NULL means no specific end time';

COMMENT ON COLUMN public.habit_schedules.is_active IS
    'Indicates whether this schedule is currently active';


COMMIT;