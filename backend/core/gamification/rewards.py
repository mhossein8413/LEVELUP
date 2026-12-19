import json
from datetime import timedelta
from uuid import UUID
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from django.db import connection, transaction
from django.utils import timezone


ACTIVITY_REWARD_RULE = "activity_completed"
STREAK_BONUS_RULE = "daily_streak_bonus"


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


def _award_activity_xp(
    cursor,
    *,
    user_id,
    activity_id,
    activity_title,
    local_date,
):
    """
    Award XP for one approved activity.

    The daily cap applies to activity rewards only.
    """

    rule = _get_reward_rule(
        cursor,
        ACTIVITY_REWARD_RULE,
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
          AND transaction_type = 'activity_reward'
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
            "activity_id": str(activity_id),
            "requested_xp": requested_xp,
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
            status,
            activity_record_id
        )
        VALUES (
            %s,
            %s,
            'activity_reward',
            %s,
            %s,
            %s,
            %s::jsonb,
            NULL,
            %s,
            'awarded',
            %s
        )
        ON CONFLICT (user_id, activity_record_id)
            WHERE transaction_type = 'activity_reward'
        DO NOTHING
        RETURNING amount
        """,
        [
            user_id,
            awarded_xp,
            activity_id,
            local_date,
            f"پاداش فعالیت تأییدشده: {activity_title}",
            metadata,
            ACTIVITY_REWARD_RULE,
            activity_id,
        ],
    )

    row = cursor.fetchone()

    return int(row[0]) if row else 0


def _upsert_streak_day(
    cursor,
    *,
    user_id,
    local_date,
    activity_created_at,
):
    """
    Add one qualifying activity to the user's streak day.

    This function is called only after an activity is approved.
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
        SELECT local_date
        FROM public.user_streak_days
        WHERE user_id = %s
        ORDER BY local_date ASC
        """,
        [user_id],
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
    Calculate the consecutive streak ending on a specific date.
    This also supports activities approved after their local date.
    """

    cursor.execute(
        """
        SELECT local_date
        FROM public.user_streak_days
        WHERE user_id = %s
        """,
        [user_id],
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


def _get_existing_activity_xp(cursor, user_id, activity_id):
    cursor.execute(
        """
        SELECT COALESCE(SUM(amount), 0)
        FROM public.xp_transactions
        WHERE user_id = %s
          AND activity_record_id = %s
          AND transaction_type = 'activity_reward'
          AND status = 'awarded'
        """,
        [user_id, activity_id],
    )

    return int(cursor.fetchone()[0] or 0)


def _get_existing_streak_bonus(cursor, user_id, local_date):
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

    return int(cursor.fetchone()[0] or 0)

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
def verify_activity_record(
    *,
    activity_id,
    actor_user_id,
    decision,
):
    """
    Approve or reject a pending activity.

    Only approved completed activities:
    - receive activity XP;
    - count toward the user's streak;
    - can generate a daily streak bonus.

    Repeated requests are idempotent.
    """

    activity_id = _parse_uuid(
        activity_id,
        "activity_id",
    )

    actor_user_id = _parse_uuid(
        actor_user_id,
        "actor_user_id",
    )

    decision = str(decision or "").strip().lower()

    if decision not in ("approve", "reject"):
        raise ValueError(
            "decision باید approve یا reject باشد."
        )

    target_verification_status = (
        "approved"
        if decision == "approve"
        else "rejected"
    )

    with connection.cursor() as cursor:

        cursor.execute(
            """
            SELECT
                id,
                user_id,
                title,
                status,
                verification_status,
                local_date,
                created_at,
                verified_at
            FROM public.activity_records
            WHERE id = %s
            FOR UPDATE
            """,
            [activity_id],
        )

        activity = cursor.fetchone()

        if activity is None:
            raise ValueError(
                "فعالیت موردنظر پیدا نشد."
            )

        (
            activity_id,
            user_id,
            title,
            activity_status,
            current_verification_status,
            local_date,
            activity_created_at,
            existing_verified_at,
        ) = activity

        if actor_user_id == user_id:
            raise ValueError(
                "نمی‌توانید فعالیت خودتان را تأیید یا رد کنید."
            )

        # A repeated request with the same decision must not
        # create another XP transaction or increment streak days.
        if current_verification_status != "pending":

            if current_verification_status != target_verification_status:
                raise ValueError(
                    "وضعیت این فعالیت قبلاً تعیین شده و قابل تغییر نیست."
                )

            if decision == "approve":
                streak = _recalculate_user_streak(
                    cursor,
                    user_id,
                )

                activity_xp = _get_existing_activity_xp(
                    cursor,
                    user_id,
                    activity_id,
                )

                streak_bonus_xp = _get_existing_streak_bonus(
                    cursor,
                    user_id,
                    local_date,
                )
            else:
                streak = None
                activity_xp = 0
                streak_bonus_xp = 0

            return {
                "activity_id": str(activity_id),
                "verification_status": current_verification_status,
                "verified_at": (
                    existing_verified_at.isoformat()
                    if existing_verified_at
                    else None
                ),
                "already_processed": True,
                "xp": {
                    "activity": activity_xp,
                    "streak_bonus": streak_bonus_xp,
                    "total": activity_xp + streak_bonus_xp,
                },
                "streak": streak,
            }

        if decision == "approve" and activity_status != "completed":
            raise ValueError(
                "فقط فعالیت‌های تکمیل‌شده قابل تأیید هستند."
            )

        cursor.execute(
            """
            UPDATE public.activity_records
            SET
                verification_status = %s,
                verified_by = %s,
                verified_at = NOW()
            WHERE id = %s
            RETURNING verified_at
            """,
            [
                target_verification_status,
                actor_user_id,
                activity_id,
            ],
        )

        verified_at = cursor.fetchone()[0]

        if decision == "reject":
            return {
                "activity_id": str(activity_id),
                "verification_status": "rejected",
                "verified_at": verified_at.isoformat(),
                "already_processed": False,
                "xp": {
                    "activity": 0,
                    "streak_bonus": 0,
                    "total": 0,
                },
                "streak": None,
            }

        # Serialize XP awards for the same user so that
        # simultaneous approvals cannot exceed the daily cap.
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
            raise ValueError(
                "حساب کاربری صاحب فعالیت پیدا نشد."
            )

        activity_xp = _award_activity_xp(
            cursor,
            user_id=user_id,
            activity_id=activity_id,
            activity_title=title,
            local_date=local_date,
        )

        _upsert_streak_day(
            cursor,
            user_id=user_id,
            local_date=local_date,
            activity_created_at=activity_created_at,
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

        return {
            "activity_id": str(activity_id),
            "verification_status": "approved",
            "verified_at": verified_at.isoformat(),
            "already_processed": False,
            "xp": {
                "activity": activity_xp,
                "streak_bonus": streak_bonus_xp,
                "total": activity_xp + streak_bonus_xp,
            },
            "streak": streak,
        }

@transaction.atomic
def register_daily_goal_streak(
    *,
    user_id,
    local_date,
    activity_created_at,
):
    """
    Register a completed daily goal as a qualifying streak day.

    Updates current and longest streak and awards the daily
    streak bonus when the streak reaches at least two days.
    """

    user_id = _parse_uuid(user_id, "user_id")

    with connection.cursor() as cursor:

        # Serialize streak updates for this user.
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
            raise ValueError(
                "حساب کاربری پیدا نشد."
            )

        # Insert or update the qualifying activity day.
        _upsert_streak_day(
            cursor,
            user_id=user_id,
            local_date=local_date,
            activity_created_at=activity_created_at,
        )

        # Recalculate current and longest streak.
        streak = _recalculate_user_streak(
            cursor,
            user_id,
        )

        # Calculate consecutive days ending on this date.
        streak_length = _get_streak_length_ending_on(
            cursor,
            user_id,
            local_date,
        )

        # Award the streak bonus once per day.
        streak_bonus_xp = _award_streak_bonus(
            cursor,
            user_id=user_id,
            local_date=local_date,
            streak_length=streak_length,
        )

    return {
        "streak": streak,
        "streak_bonus_xp": streak_bonus_xp,
        "streak_length": streak_length,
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