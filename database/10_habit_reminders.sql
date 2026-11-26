BEGIN;

-- ایجاد UUID در صورت نیاز
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ساخت جدول یادآورهای عادت
CREATE TABLE public.habit_reminders (
    id UUID NOT NULL DEFAULT gen_random_uuid(),

    habit_id UUID NOT NULL,

    remind_at TIME WITHOUT TIME ZONE NOT NULL,

    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    channel VARCHAR(20) NOT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    -- کلید اصلی
    CONSTRAINT pk_habit_reminders
        PRIMARY KEY (id),

    -- ارتباط با جدول habits
    CONSTRAINT fk_habit_reminders_habit
        FOREIGN KEY (habit_id)
        REFERENCES public.habits(id)
        ON DELETE CASCADE,

    -- محدود کردن کانال‌های یادآوری
    CONSTRAINT chk_habit_reminders_channel
        CHECK (channel IN ('push', 'email'))
);

-- ایندکس برای جست‌وجوی یادآورهای یک عادت
CREATE INDEX idx_habit_reminders_habit_id
    ON public.habit_reminders(habit_id);

-- توضیحات جدول و ستون‌ها
COMMENT ON TABLE public.habit_reminders
    IS 'Stores scheduled reminders for user habits';

COMMENT ON COLUMN public.habit_reminders.remind_at
    IS 'Local reminder time interpreted using the user profile timezone';

COMMENT ON COLUMN public.habit_reminders.channel
    IS 'Notification channel: push or email';

COMMENT ON COLUMN public.habit_reminders.is_active
    IS 'Indicates whether this reminder is enabled';

COMMIT;