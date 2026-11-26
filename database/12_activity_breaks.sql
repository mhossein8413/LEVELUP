
BEGIN;

-- برای استفاده از عملگر برابری UUID در GiST
-- ممکن است این افزونه از قبل نصب شده باشد.
CREATE EXTENSION IF NOT EXISTS btree_gist;


-- ایجاد جدول استراحت‌های فعالیت
CREATE TABLE public.activity_breaks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    activity_record_id UUID NOT NULL,

    start_at TIMESTAMPTZ NOT NULL,

    end_at TIMESTAMPTZ NULL,

    duration_seconds INTEGER NULL,

    -- ارتباط با جدول activity_records
    CONSTRAINT fk_activity_breaks_activity_record
        FOREIGN KEY (activity_record_id)
        REFERENCES public.activity_records(id)
        ON DELETE CASCADE,

    -- زمان پایان نباید قبل از زمان شروع باشد
    CONSTRAINT ck_activity_breaks_end_after_start
        CHECK (
            end_at IS NULL
            OR end_at >= start_at
        ),

    -- اگر استراحت هنوز تمام نشده، مدت آن NULL است.
    -- اگر پایان ثبت شده باشد، مدت باید عددی نامنفی باشد.
    CONSTRAINT ck_activity_breaks_duration_consistency
        CHECK (
            (end_at IS NULL AND duration_seconds IS NULL)
            OR
            (
                end_at IS NOT NULL
                AND duration_seconds IS NOT NULL
                AND duration_seconds >= 0
            )
        ),

    -- جلوگیری از هم‌پوشانی استراحت‌های یک فعالیت
    CONSTRAINT ex_activity_breaks_no_overlap
        EXCLUDE USING gist (
            activity_record_id WITH =,
            tstzrange(start_at, end_at, '[)') WITH &&
        )
);


-- تابع محاسبه خودکار مدت استراحت
CREATE OR REPLACE FUNCTION public.calculate_activity_break_duration()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF NEW.end_at IS NULL THEN
        NEW.duration_seconds := NULL;
    ELSE
        NEW.duration_seconds :=
            FLOOR(
                EXTRACT(EPOCH FROM (NEW.end_at - NEW.start_at))
            )::INTEGER;
    END IF;

    RETURN NEW;
END;
$$;


-- اجرای تابع هنگام درج یا ویرایش رکورد
CREATE TRIGGER trg_activity_breaks_duration
BEFORE INSERT OR UPDATE
ON public.activity_breaks
FOR EACH ROW
EXECUTE FUNCTION public.calculate_activity_break_duration();


COMMIT;
