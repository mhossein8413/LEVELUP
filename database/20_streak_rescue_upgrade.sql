-- LEVELUP | Adaptive Streak Rescue
-- Apply this migration to the existing PostgreSQL database once.
-- This migration is additive and keeps the existing rescue table and XP ledger.

BEGIN;

ALTER TABLE public.streak_rescue_challenges
    ADD COLUMN IF NOT EXISTS protected_date DATE,
    ADD COLUMN IF NOT EXISTS strategy_code VARCHAR(50),
    ADD COLUMN IF NOT EXISTS plan_data JSONB NOT NULL DEFAULT '{}'::jsonb;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chk_streak_rescue_plan_data_object'
          AND conrelid = 'public.streak_rescue_challenges'::regclass
    ) THEN
        ALTER TABLE public.streak_rescue_challenges
            ADD CONSTRAINT chk_streak_rescue_plan_data_object
            CHECK (jsonb_typeof(plan_data) = 'object');
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chk_streak_rescue_protected_date'
          AND conrelid = 'public.streak_rescue_challenges'::regclass
    ) THEN
        ALTER TABLE public.streak_rescue_challenges
            ADD CONSTRAINT chk_streak_rescue_protected_date
            CHECK (protected_date IS NULL OR protected_date < trigger_date);
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_streak_rescue_protected_days
    ON public.streak_rescue_challenges (user_id, protected_date)
    WHERE status = 'completed' AND protected_date IS NOT NULL;

-- Keep any existing administrator-configured rule unchanged.
INSERT INTO public.xp_reward_rules (
    rule_code,
    xp_amount,
    daily_xp_cap,
    is_active,
    description
)
VALUES (
    'streak_rescue_completed',
    15,
    NULL,
    TRUE,
    'پاداش تکمیل موفق مأموریت نجات هوشمند استریک'
)
ON CONFLICT (rule_code) DO NOTHING;

COMMIT;
