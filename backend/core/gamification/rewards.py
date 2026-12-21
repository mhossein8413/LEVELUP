import json
from datetime import timedelta
from uuid import UUID
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
from decimal import Decimal

from django.db import connection, transaction
from django.utils import timezone

from gamification.streak_rescue import complete_rescue_for_activity


STREAK_BONUS_RULE = "daily_streak_bonus"

DAILY_GOAL_DURATION_UNIT_FACTORS = {
    "second": 1,
    "seconds": 1,
    "sec": 1,
    "s": 1,
    "ثانیه": 1,
    "minute": 60,
    "minutes": 60,
    "min": 60,
    "mins": 60,
    "دقیقه": 60,
    "hour": 3600,
    "hours": 3600,
    "hr": 3600,
    "h": 3600,
    "ساعت": 3600,
}


def _parse_uuid(value, field_name):
    try:
        return UUID(str(value))
    except (ValueError, TypeError, AttributeError):
        raise ValueError(f"{field_name} معتبر نیست.")


def _get_user_today(cursor, user_id):
    """
    Return today's date in the user's configured timezone.
    """

    cursor.execute(
        """
        SELECT timezone
        FROM public.user_profiles
        WHERE user_id = %s
        """,
        [user_id],
    )

    row = cursor.fetchone()
    timezone_name = row[0] if row and row[0] else "UTC"

    try:
        user_timezone = ZoneInfo(timezone_name)
    except (ZoneInfoNotFoundError, ValueError):
        user_timezone = ZoneInfo("UTC")

    return timezone.now().astimezone(user_timezone).date()


def _get_reward_rule(cursor, rule_code):
    cursor.execute(
        """
        SELECT xp_amount, daily_xp_cap
        FROM public.xp_reward_rules
        WHERE rule_code = %s
          AND is_active = TRUE
        LIMIT 1
        """,
        [rule_code],
    )

    row = cursor.fetchone()

    if row is None:
        return None

    xp_amount, daily_xp_cap = row

    if xp_amount is None or int(xp_amount) <= 0:
        return None

    return {
        "xp_amount": int(xp_amount),
        "daily_xp_cap": (
            int(daily_xp_cap)
            if daily_xp_cap is not None
            else None
        ),
    }


def _upsert_streak_day(
    cursor,
    *,
    user_id,
    local_date,
    activity_created_at,
):
    """
    Add one successfully registered completed activity to the user's streak day.

    Activities are self-reported and do not require manual approval.
    """

    cursor.execute(
        """
        INSERT INTO public.user_streak_days (
            user_id,
            local_date,
            qualifying_activity_count,
            first_activity_at,
            last_activity_at,
            created_at,
            updated_at
        )
        VALUES (
            %s,
            %s,
            1,
            %s,
            %s,
            NOW(),
            NOW()
        )
        ON CONFLICT (user_id, local_date)
        DO UPDATE SET
            qualifying_activity_count =
                public.user_streak_days.qualifying_activity_count + 1,
            first_activity_at = LEAST(
                public.user_streak_days.first_activity_at,
                EXCLUDED.first_activity_at
            ),
            last_activity_at = GREATEST(
                public.user_streak_days.last_activity_at,
                EXCLUDED.last_activity_at
            ),
            updated_at = NOW()
        """,
        [
            user_id,
            local_date,
            activity_created_at,
            activity_created_at,
        ],
    )


def _calculate_streak_values(days, today):
    """
    Calculate longest and currently active streak.

    A streak remains active if the latest qualifying day
    is today or yesterday.
    """

    if not days:
        return {
            "current_streak": 0,
            "longest_streak": 0,
            "last_activity_date": None,
        }

    longest_streak = 0
    running_streak = 0
    previous_date = None

    for day in days:
        if (
            previous_date is not None
            and day == previous_date + timedelta(days=1)
        ):
            running_streak += 1
        else:
            running_streak = 1

        longest_streak = max(
            longest_streak,
            running_streak,
        )

        previous_date = day

    last_activity_date = days[-1]
    current_streak = 0

    if last_activity_date in (
        today,
        today - timedelta(days=1),
    ):
        current_streak = 1
        expected_previous_date = (
            last_activity_date - timedelta(days=1)
        )

        for day in reversed(days[:-1]):
            if day == expected_previous_date:
                current_streak += 1
                expected_previous_date -= timedelta(days=1)

            elif day < expected_previous_date:
                break

    return {
        "current_streak": current_streak,
        "longest_streak": longest_streak,
        "last_activity_date": last_activity_date,
    }


def _recalculate_user_streak(cursor, user_id):
    """
    Recalculate the user's current and longest streak
    from the complete list of qualifying days.
    """

    cursor.execute(
        """
        SELECT streak_date
        FROM (
            SELECT local_date AS streak_date
            FROM public.user_streak_days
            WHERE user_id = %s

            UNION

            SELECT protected_date AS streak_date
            FROM public.streak_rescue_challenges
            WHERE user_id = %s
              AND status = 'completed'
              AND protected_date IS NOT NULL
        ) AS effective_streak_days
        ORDER BY streak_date ASC
        """,
        [user_id, user_id],
    )

    days = [
        row[0]
        for row in cursor.fetchall()
    ]

    today = _get_user_today(
        cursor,
        user_id,
    )

    streak = _calculate_streak_values(
        days,
        today,
    )

    cursor.execute(
        """
        INSERT INTO public.user_streaks (
            user_id,
            current_streak,
            longest_streak,
            last_activity_date,
            updated_at
        )
        VALUES (
            %s,
            %s,
            %s,
            %s,
            NOW()
        )
        ON CONFLICT (user_id)
        DO UPDATE SET
            current_streak = EXCLUDED.current_streak,
            longest_streak = EXCLUDED.longest_streak,
            last_activity_date = EXCLUDED.last_activity_date,
            updated_at = NOW()
        """,
        [
            user_id,
            streak["current_streak"],
            streak["longest_streak"],
            streak["last_activity_date"],
        ],
    )

    return {
        "current_streak": streak["current_streak"],
        "longest_streak": streak["longest_streak"],
        "last_activity_date": (
            streak["last_activity_date"].isoformat()
            if streak["last_activity_date"]
            else None
        ),
    }


def _get_streak_length_ending_on(cursor, user_id, local_date):
    """
    Calculate the consecutive streak ending on a specific local date.
    """

    cursor.execute(
        """
        SELECT streak_date
        FROM (
            SELECT local_date AS streak_date
            FROM public.user_streak_days
            WHERE user_id = %s

            UNION

            SELECT protected_date AS streak_date
            FROM public.streak_rescue_challenges
            WHERE user_id = %s
              AND status = 'completed'
              AND protected_date IS NOT NULL
        ) AS effective_streak_days
        """,
        [user_id, user_id],
    )

    qualifying_days = {
        row[0]
        for row in cursor.fetchall()
    }

    if local_date not in qualifying_days:
        return 0

    streak_length = 1
    expected_date = local_date - timedelta(days=1)

    while expected_date in qualifying_days:
        streak_length += 1
        expected_date -= timedelta(days=1)

    return streak_length


def _award_streak_bonus(
    cursor,
    *,
    user_id,
    local_date,
    streak_length,
):
    """
    Award the daily streak bonus once for a qualifying streak day.
    """

    if streak_length < 2:
        return 0

    rule = _get_reward_rule(
        cursor,
        STREAK_BONUS_RULE,
    )

    if rule is None:
        return 0

    requested_xp = rule["xp_amount"]
    daily_cap = rule["daily_xp_cap"]

    cursor.execute(
        """
        SELECT COALESCE(SUM(amount), 0)
        FROM public.xp_transactions
        WHERE user_id = %s
          AND source_date = %s
          AND transaction_type = 'streak_bonus'
          AND status = 'awarded'
        """,
        [user_id, local_date],
    )

    already_awarded = int(cursor.fetchone()[0] or 0)

    if daily_cap is not None:
        remaining_xp = daily_cap - already_awarded

        if remaining_xp <= 0:
            return 0

        awarded_xp = min(requested_xp, remaining_xp)
    else:
        awarded_xp = requested_xp

    if awarded_xp <= 0:
        return 0

    metadata = json.dumps(
        {
            "streak_length": streak_length,
            "awarded_xp": awarded_xp,
            "daily_xp_cap": daily_cap,
        },
        ensure_ascii=False,
    )

    cursor.execute(
        """
        INSERT INTO public.xp_transactions (
            user_id,
            amount,
            transaction_type,
            source_id,
            source_date,
            description,
            metadata,
            created_by,
            rule_code,
            status
        )
        VALUES (
            %s,
            %s,
            'streak_bonus',
            NULL,
            %s,
            %s,
            %s::jsonb,
            NULL,
            %s,
            'awarded'
        )
        ON CONFLICT (user_id, source_date)
            WHERE transaction_type = 'streak_bonus'
        DO NOTHING
        RETURNING amount
        """,
        [
            user_id,
            awarded_xp,
            local_date,
            f"پاداش حفظ زنجیره فعالیت {streak_length} روزه",
            metadata,
            STREAK_BONUS_RULE,
        ],
    )

    row = cursor.fetchone()

    return int(row[0]) if row else 0


def _is_daily_goal_completed(
    cursor,
    *,
    user_id,
    habit_id,
    local_date,
):
    cursor.execute(
        """
        SELECT
            h.goal_direction,
            at.tracking_mode,
            hg.target_value,
            hg.unit
        FROM public.habits AS h
        JOIN public.activity_types AS at
            ON at.id = h.activity_type_id
        JOIN public.habit_goals AS hg
            ON hg.habit_id = h.id
        WHERE h.id = %s
          AND h.user_id = %s
          AND hg.period_type = 'daily'
          AND hg.valid_from <= %s
          AND (
                hg.valid_to IS NULL
                OR hg.valid_to >= %s
          )
        ORDER BY hg.valid_from DESC
        LIMIT 1
        """,
        [
            habit_id,
            user_id,
            local_date,
            local_date,
        ],
    )

    goal = cursor.fetchone()

    if goal is None:
        return False

    goal_direction, tracking_mode, target_value, goal_unit = goal

    if target_value is None:
        return False

    target_value = Decimal(str(target_value))

    cursor.execute(
        """
        SELECT
            COUNT(*),
            COALESCE(SUM(duration_seconds), 0),
            COALESCE(SUM(quantity), 0),
            MAX(unit)
        FROM public.activity_records
        WHERE user_id = %s
          AND habit_id = %s
          AND local_date = %s
          AND status = 'completed'
          AND verification_status = 'approved'
        """,
        [
            user_id,
            habit_id,
            local_date,
        ],
    )

    completed_count, duration_seconds, quantity, recorded_unit = (
        cursor.fetchone()
    )

    completed_count = int(completed_count)

    if tracking_mode == "boolean":
        return (
            completed_count > 0
            and Decimal(completed_count) >= target_value
        )

    # Decrease and avoid require end-of-day evaluation.
    if goal_direction not in ("increase", "maintain"):
        return False

    if target_value <= 0:
        return False

    if tracking_mode == "duration":
        normalized_unit = (goal_unit or "").strip().lower()

        factor = DAILY_GOAL_DURATION_UNIT_FACTORS.get(
            normalized_unit
        )

        if factor is None:
            return False

        current_value = (
            Decimal(int(duration_seconds))
            / Decimal(factor)
        )

    elif tracking_mode in ("count", "quantity"):

        if recorded_unit != goal_unit:
            return False

        current_value = Decimal(str(quantity))

    else:
        return False

    return current_value >= target_value

@transaction.atomic
def award_daily_goal_reward(
    *,
    user_id,
    habit_id,
    local_date,
    habit_title,
):
    """
    Award exactly 1 XP when a daily habit goal is completed.

    The unique database index prevents duplicate rewards
    for the same user, habit and date.
    """

    user_id = _parse_uuid(user_id, "user_id")
    habit_id = _parse_uuid(habit_id, "habit_id")

    metadata = json.dumps(
        {
            "habit_id": str(habit_id),
            "goal_type": "daily",
        },
        ensure_ascii=False,
    )

    with connection.cursor() as cursor:
        cursor.execute(
            """
            INSERT INTO public.xp_transactions (
                user_id,
                amount,
                transaction_type,
                source_id,
                source_date,
                description,
                metadata,
                created_by,
                status
            )
            VALUES (
                %s,
                1,
                'daily_goal_reward',
                %s,
                %s,
                %s,
                %s::jsonb,
                NULL,
                'awarded'
            )
            ON CONFLICT (
                user_id,
                source_id,
                source_date
            )
            WHERE transaction_type = 'daily_goal_reward'
            DO NOTHING
            RETURNING amount
            """,
            [
                user_id,
                habit_id,
                local_date,
                f"پاداش تکمیل هدف روزانه: {habit_title}",
                metadata,
            ],
        )

        row = cursor.fetchone()

    return int(row[0]) if row else 0

@transaction.atomic
def register_completed_activity_rewards(
    *,
    user_id,
    activity_id,
    activity_title,
    local_date,
    activity_created_at,
    habit_id=None,
    habit_title=None,
):
    """
    Register streak progress and goal-completion rewards after
    a completed activity has been created.

    No XP is awarded merely for creating an activity.
    One XP is awarded only when the daily habit target is reached.
    Streak bonuses remain a separate reward.
    """

    user_id = _parse_uuid(user_id, "user_id")
    activity_id = _parse_uuid(activity_id, "activity_id")

    if habit_id is not None:
        habit_id = _parse_uuid(habit_id, "habit_id")

    daily_goal_completed = False
    daily_goal_xp = 0

    with connection.cursor() as cursor:
        # Serialize rewards and streak updates for this user.
        cursor.execute(
            """
            SELECT id
            FROM public.users
            WHERE id = %s
            FOR UPDATE
            """,
            [user_id],
        )

        if cursor.fetchone() is None:
            raise ValueError("حساب کاربری پیدا نشد.")

        # Check the accumulated activity records for this habit/date.
        # Decrease and avoid goals are intentionally excluded here:
        # they need an end-of-day evaluation before they can be rewarded.
        if habit_id is not None:
            daily_goal_completed = _is_daily_goal_completed(
                cursor,
                user_id=user_id,
                habit_id=habit_id,
                local_date=local_date,
            )

        # A successfully recorded completed activity qualifies the
        # user's streak immediately; no verification step is involved.
        _upsert_streak_day(
            cursor,
            user_id=user_id,
            local_date=local_date,
            activity_created_at=activity_created_at,
        )

        # A rescue is completed only when this real activity makes the
        # accepted micro-mission reach its personalized threshold.
        streak_rescue = complete_rescue_for_activity(
            cursor,
            user_id=user_id,
            activity_id=activity_id,
            habit_id=habit_id,
            local_date=local_date,
        )

        streak = _recalculate_user_streak(
            cursor,
            user_id,
        )

        streak_length = _get_streak_length_ending_on(
            cursor,
            user_id,
            local_date,
        )

        streak_bonus_xp = _award_streak_bonus(
            cursor,
            user_id=user_id,
            local_date=local_date,
            streak_length=streak_length,
        )

    # The unique constraint/index for (user, habit, date) prevents
    # multiple daily-goal rewards if the goal is reached by later records.
    if daily_goal_completed:
        daily_goal_xp = award_daily_goal_reward(
            user_id=user_id,
            habit_id=habit_id,
            local_date=local_date,
            habit_title=habit_title or activity_title,
        )

    streak_rescue_xp = int(streak_rescue.get("reward_xp", 0)) if streak_rescue else 0

    # Badge progress is synchronized after the activity, streak and daily-goal
    # records have been written. A nested atomic block inside the service keeps
    # a missing/temporarily unavailable badge table from breaking activity logs.
    achievement_result = {
        "newly_unlocked": [],
        "newly_awarded_xp": 0,
    }
    try:
        from gamification.achievements import sync_user_achievements

        achievement_result = sync_user_achievements(user_id)
    except Exception:
        import logging
        logging.getLogger(__name__).exception(
            "Achievement synchronization failed after activity registration."
        )

    achievement_xp = int(achievement_result.get("newly_awarded_xp", 0))
    total_xp = (
        daily_goal_xp
        + streak_bonus_xp
        + streak_rescue_xp
        + achievement_xp
    )

    return {
        "daily_goal_completed": daily_goal_completed,
        "streak": streak,
        "streak_length": streak_length,
        "streak_rescue": streak_rescue,
        "achievements": achievement_result.get("newly_unlocked", []),
        "xp": {
            # Retained as zero for compatibility with callers expecting
            # the previous response shape. Per-activity XP is disabled.
            "activity": 0,
            "daily_goal": daily_goal_xp,
            "streak_bonus": streak_bonus_xp,
            "streak_rescue": streak_rescue_xp,
            "achievement": achievement_xp,
            "total": total_xp,
        },
    }


@transaction.atomic
def refresh_user_streak(user_id):
    """
    Refresh the stored current streak.

    Useful when the dashboard is opened after one or more
    inactive days have passed.
    """

    user_id = _parse_uuid(
        user_id,
        "user_id",
    )

    with connection.cursor() as cursor:
        return _recalculate_user_streak(
            cursor,
            user_id,
        )