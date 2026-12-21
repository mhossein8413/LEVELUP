-- LEVEL UP Achievements / Badges
-- Requires the existing users, activity_records, user_streaks, challenges,
-- challenge_participants and social feed tables.
-- Run once against levelup_db after phases 1-3 have been applied.

BEGIN;

CREATE TABLE IF NOT EXISTS public.achievement_badges (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(80) NOT NULL UNIQUE,
    title VARCHAR(160) NOT NULL,
    description VARCHAR(700) NOT NULL,
    category VARCHAR(30) NOT NULL,
    tier VARCHAR(20) NOT NULL,
    icon VARCHAR(80) NOT NULL DEFAULT 'military_tech',
    xp_reward INTEGER NOT NULL DEFAULT 0,
    criteria_type VARCHAR(60) NOT NULL,
    criteria_target NUMERIC(14, 2) NOT NULL,
    criteria_config JSONB NOT NULL DEFAULT '{}'::JSONB,
    sort_order INTEGER NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT ck_achievement_badges_category
        CHECK (category IN ('streak', 'focus', 'social')),
    CONSTRAINT ck_achievement_badges_tier
        CHECK (tier IN ('bronze', 'silver', 'gold', 'legendary')),
    CONSTRAINT ck_achievement_badges_xp
        CHECK (xp_reward >= 0),
    CONSTRAINT ck_achievement_badges_target
        CHECK (criteria_target > 0),
    CONSTRAINT ck_achievement_badges_config_object
        CHECK (JSONB_TYPEOF(criteria_config) = 'object')
);

CREATE INDEX IF NOT EXISTS idx_achievement_badges_category_order
    ON public.achievement_badges (category, sort_order, id)
    WHERE is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_achievement_badges_tier_order
    ON public.achievement_badges (tier, sort_order, id)
    WHERE is_active = TRUE;

CREATE TABLE IF NOT EXISTS public.user_achievement_badges (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    badge_id UUID NOT NULL,
    progress_value NUMERIC(14, 2) NOT NULL DEFAULT 0,
    unlocked_at TIMESTAMPTZ,
    is_featured BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_user_achievement_badges_user
        FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE,
    CONSTRAINT fk_user_achievement_badges_badge
        FOREIGN KEY (badge_id) REFERENCES public.achievement_badges(id) ON DELETE CASCADE,
    CONSTRAINT uq_user_achievement_badges_user_badge
        UNIQUE (user_id, badge_id),
    CONSTRAINT ck_user_achievement_badges_progress
        CHECK (progress_value >= 0)
);

CREATE INDEX IF NOT EXISTS idx_user_achievement_badges_recent
    ON public.user_achievement_badges (user_id, unlocked_at DESC, id DESC)
    WHERE unlocked_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_user_achievement_badges_featured
    ON public.user_achievement_badges (user_id, is_featured)
    WHERE is_featured = TRUE AND unlocked_at IS NOT NULL;

-- The xp_transactions.rule_code foreign key requires a corresponding rule.
-- Badge XP is read from achievement_badges.xp_reward; this rule is a stable
-- ledger identifier and its xp_amount is intentionally not used as the award.
INSERT INTO public.xp_reward_rules (
    rule_code, xp_amount, daily_xp_cap, is_active, description
)
VALUES (
    'achievement_unlocked',
    0,
    NULL,
    TRUE,
    'ثبت پاداش XP برای باز شدن نشان دستاورد'
)
ON CONFLICT (rule_code) DO UPDATE SET
    is_active = TRUE,
    description = EXCLUDED.description,
    updated_at = CURRENT_TIMESTAMP;

-- Extend the canonical XP ledger's allowed transaction types. The original
-- schema has a CHECK constraint that does not yet include badge rewards.
ALTER TABLE public.xp_transactions
    DROP CONSTRAINT IF EXISTS chk_xp_transaction_type;

ALTER TABLE public.xp_transactions
    ADD CONSTRAINT chk_xp_transaction_type
    CHECK (
        transaction_type IN (
            'daily_goal_reward',
            'challenge_reward',
            'admin_adjustment',
            'activity_reward',
            'streak_bonus',
            'streak_rescue_reward',
            'achievement_reward'
        )
    );

ALTER TABLE public.xp_transactions
    DROP CONSTRAINT IF EXISTS chk_xp_achievement_reward;

ALTER TABLE public.xp_transactions
    ADD CONSTRAINT chk_xp_achievement_reward
    CHECK (
        transaction_type <> 'achievement_reward'
        OR (
            amount > 0
            AND source_id IS NOT NULL
            AND source_date IS NOT NULL
            AND created_by IS NULL
            AND rule_code IS NOT NULL
        )
    );

-- Keep achievement bonus XP in the same canonical ledger used by summaries
-- and leaderboards. source_id points to user_achievement_badges.id.
CREATE UNIQUE INDEX IF NOT EXISTS uq_xp_achievement_reward
    ON public.xp_transactions (user_id, source_id)
    WHERE transaction_type = 'achievement_reward'
      AND source_id IS NOT NULL;

INSERT INTO public.achievement_badges (
    code, title, description, category, tier, icon,
    xp_reward, criteria_type, criteria_target, criteria_config, sort_order
)
VALUES
    (
        'streak_7',
        'آتش استمرار (۷ روز پیاپی)',
        'ثبت حداقل یک فعالیت معتبر در ۷ روز پیاپی.',
        'streak', 'gold', 'local_fire_department',
        200, 'streak_days', 7,
        '{"metric":"longest_streak"}'::JSONB, 10
    ),
    (
        'early_bird_3',
        'جنگجوی سحرخیز (۵:۳۰ صبح)',
        'ثبت فعالیت در سه روز متمایز از هفت روز اخیر، حداکثر تا ساعت ۰۵:۳۰ صبح به وقت محلی حساب.',
        'streak', 'silver', 'wb_sunny',
        150, 'early_bird_days', 3,
        '{"window_days":7,"before_local_time":"05:30"}'::JSONB, 20
    ),
    (
        'streak_30',
        'غول استمرار ۳۰ روزه',
        'ثبت فعالیت معتبر برای ۳۰ روز تقویمی پیاپی.',
        'streak', 'legendary', 'whatshot',
        500, 'streak_days', 30,
        '{"metric":"longest_streak"}'::JSONB, 30
    ),
    (
        'focus_20h',
        'شکارچی زمان (۲۰ ساعت پومودورو)',
        'تکمیل مجموع ۲۰ ساعت جلسه تمرکز با تایمر لِول‌آپ.',
        'focus', 'gold', 'timer',
        250, 'focus_seconds', 72000,
        '{"source":"timer","unit":"seconds"}'::JSONB, 110
    ),
    (
        'focus_100h',
        'ماراتن تمرکز ۱۰۰ ساعته',
        'ثبت ۱۰۰ ساعت جلسه تمرکز تکمیل‌شده با تایمر لِول‌آپ.',
        'focus', 'legendary', 'psychology',
        750, 'focus_seconds', 360000,
        '{"source":"timer","unit":"seconds"}'::JSONB, 120
    ),
    (
        'reading_500',
        'کرم کتاب طلایی (مطالعه ۵۰۰ صفحه)',
        'ثبت مجموع حداقل ۵۰۰ صفحه مطالعه در فعالیت‌های تکمیل‌شده.',
        'focus', 'legendary', 'auto_stories',
        350, 'reading_pages', 500,
        '{"accepted_units":["page","pages","صفحه","ورق"]}'::JSONB, 130
    ),
    (
        'meditation_7',
        'استاد مینیمالیسم ذهن',
        'ثبت ۷ جلسه تکمیل‌شده مدیتیشن یا مراقبه، هر جلسه حداقل ۱۰ دقیقه.',
        'focus', 'silver', 'spa',
        180, 'meditation_sessions', 7,
        '{"minimum_duration_seconds":600}'::JSONB, 140
    ),
    (
        'activity_50',
        'پیشرو و پیوسته',
        'ثبت ۵۰ فعالیت تکمیل‌شده و معتبر در لِول‌آپ.',
        'focus', 'silver', 'task_alt',
        150, 'activity_count', 50,
        '{"status":"completed","verification_status":"approved"}'::JSONB, 150
    ),
    (
        'challenge_first',
        'اولین فتح گروهی',
        'تکمیل موفقیت‌آمیز عضویت در اولین چالش.',
        'social', 'bronze', 'flag',
        100, 'challenge_completions', 1,
        '{"participant_status":"completed"}'::JSONB, 210
    ),
    (
        'cheer_50',
        'روحیه ورزشی (تشویق ۵۰ دوست)',
        'ثبت ۵۰ واکنش تشویقی فعال به پست‌های دیگر کاربران.',
        'social', 'bronze', 'favorite',
        100, 'cheer_reactions', 50,
        '{"reaction_type":"cheer","exclude_own_posts":true}'::JSONB, 220
    ),
    (
        'challenge_leader_10',
        'رهبر چالش گروهی',
        'ساخت و میزبانی چالشی که دست‌کم ۱۰ شرکت‌کننده فعال یا تکمیل‌کننده داشته باشد.',
        'social', 'gold', 'groups',
        400, 'challenge_leader_members', 10,
        '{"participant_statuses":["active","completed"],"includes_creator":true}'::JSONB, 230
    )
ON CONFLICT (code) DO UPDATE SET
    title = EXCLUDED.title,
    description = EXCLUDED.description,
    category = EXCLUDED.category,
    tier = EXCLUDED.tier,
    icon = EXCLUDED.icon,
    xp_reward = EXCLUDED.xp_reward,
    criteria_type = EXCLUDED.criteria_type,
    criteria_target = EXCLUDED.criteria_target,
    criteria_config = EXCLUDED.criteria_config,
    sort_order = EXCLUDED.sort_order,
    is_active = TRUE,
    updated_at = CURRENT_TIMESTAMP;

COMMENT ON TABLE public.achievement_badges IS
    'Catalog of measurable LEVEL UP achievements and their XP rewards.';
COMMENT ON TABLE public.user_achievement_badges IS
    'Per-user achievement progress, unlock timestamps and featured profile badges.';

COMMIT;
