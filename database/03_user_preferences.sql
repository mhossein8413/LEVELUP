BEGIN;

CREATE TABLE public.user_preferences (
    user_id UUID NOT NULL,

    profile_visibility VARCHAR(20) NOT NULL DEFAULT 'friends',

    show_on_leaderboard BOOLEAN NOT NULL DEFAULT FALSE,
    allow_friend_requests BOOLEAN NOT NULL DEFAULT TRUE,
    show_activity BOOLEAN NOT NULL DEFAULT FALSE,

    language VARCHAR(10) NOT NULL DEFAULT 'fa',
    theme VARCHAR(10) NOT NULL DEFAULT 'light',

    notifications_push_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    notifications_sms_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    weekly_email_report_enabled BOOLEAN NOT NULL DEFAULT TRUE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT pk_user_preferences
        PRIMARY KEY (user_id),

    CONSTRAINT fk_user_preferences_user
        FOREIGN KEY (user_id)
        REFERENCES public.users(id)
        ON DELETE CASCADE,

    CONSTRAINT ck_user_preferences_visibility
        CHECK (
            profile_visibility IN ('public', 'friends', 'private')
        ),

    CONSTRAINT ck_user_preferences_language
        CHECK (BTRIM(language) <> ''),

    CONSTRAINT ck_user_preferences_theme
        CHECK (theme IN ('light', 'dark', 'system'))
);

-- به‌روزرسانی خودکار updated_at هنگام تغییر تنظیمات
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_user_preferences_updated_at
BEFORE UPDATE ON public.user_preferences
FOR EACH ROW
EXECUTE FUNCTION public.set_updated_at();

-- توضیحات جدول و ستون‌ها
COMMENT ON TABLE public.user_preferences IS
'تنظیمات شخصی، حریم خصوصی و اعلان‌های هر کاربر';

COMMENT ON COLUMN public.user_preferences.profile_visibility IS
'سطح دسترسی به پروفایل: public, friends, private';

COMMENT ON COLUMN public.user_preferences.theme IS
'پوسته رابط کاربری: light, dark, system';

COMMENT ON COLUMN public.user_preferences.show_on_leaderboard IS
'مشخص می‌کند کاربر در رتبه‌بندی نمایش داده شود یا خیر';

COMMENT ON COLUMN public.user_preferences.allow_friend_requests IS
'مشخص می‌کند کاربر درخواست دوستی دریافت کند یا خیر';

COMMENT ON COLUMN public.user_preferences.show_activity IS
'مشخص می‌کند فعالیت‌های کاربر برای دیگران قابل مشاهده باشد یا خیر';

COMMIT;