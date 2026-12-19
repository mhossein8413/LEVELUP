from datetime import datetime
from decimal import Decimal, InvalidOperation
from uuid import UUID
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
from django.db import connection, transaction
from django.utils import timezone
from goals.services import get_habit_schedule_status
from gamification.rewards import (
    award_daily_goal_reward,
    register_daily_goal_streak,
)


ALLOWED_OUTCOMES = {
    "success",
    "partial",
    "failure",
    "neutral",
}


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
        return str(UUID(str(value)))
    except (ValueError, TypeError, AttributeError):
        raise ValueError(
            f"{field_name} باید یک UUID معتبر باشد."
        )


def _get_user_today(user_id):
    """
Get today's date using the authenticated user's timezone.
"""
    with connection.cursor() as cursor:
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


def _parse_positive_decimal(value, field_name):
    if value is None or isinstance(value, bool):
        raise ValueError(
            f"{field_name} الزامی است."
        )
    try:
        number = Decimal(str(value))
    except (InvalidOperation, ValueError, TypeError):
        raise ValueError(
            f"{field_name} باید عددی باشد."
        )
    if not number.is_finite() or number <= 0:
        raise ValueError(
            f"{field_name} باید عددی بزرگ‌تر از صفر باشد."
        )
    return number


def _get_activity_type(activity_type_id):
    with connection.cursor() as cursor:
        cursor.execute(
            """
SELECT

    id,

    name,

    tracking_mode,

    default_unit

FROM public.activity_types

WHERE id = %s

  AND is_active = TRUE
""",
            [activity_type_id],
        )
        row = cursor.fetchone()
    if row is None:
        raise ValueError(
            "نوع فعالیت انتخاب‌شده وجود ندارد یا غیرفعال است."
        )
    return {
        "id": str(row[0]),
        "name": row[1],
        "tracking_mode": row[2],
        "default_unit": row[3],
    }


def _get_user_habit(user_id, habit_id, activity_type_id, today):
    """
Verify that the selected habit belongs to the user

and matches the selected activity type.
"""
    with connection.cursor() as cursor:
        cursor.execute(
            """
SELECT

    id,

    title,

    activity_type_id,

    status,

    start_date,

    end_date

FROM public.habits

WHERE id = %s

  AND user_id = %s
""",
            [habit_id, user_id],
        )
        row = cursor.fetchone()
    if row is None:
        raise ValueError(
            "عادت انتخاب‌شده یافت نشد."
        )
    (
        habit_id,
        title,
        habit_activity_type_id,
        habit_status,
        start_date,
        end_date,
    ) = row
    if str(habit_activity_type_id) != activity_type_id:
        raise ValueError(
            "نوع فعالیت باید با نوع فعالیت عادت یکسان باشد."
        )
    if habit_status != "active":
        raise ValueError(
            "فقط برای عادت‌های فعال می‌توان فعالیت ثبت کرد."
        )
    if today < start_date:
        raise ValueError(
            "تاریخ شروع این عادت هنوز نرسیده است."
        )
    if end_date and today > end_date:
        raise ValueError(
            "مهلت این عادت به پایان رسیده است."
        )
        # Check whether the habit is scheduled and
    # whether its activity logging window is currently open.
    schedule_status = get_habit_schedule_status(
        user_id=user_id,
        habit_id=habit_id,
    )
    if not schedule_status or not schedule_status.get("can_log_activity"):
        status_code = (
            schedule_status.get("status")
            if schedule_status
            else None
        )
        if status_code == "not_configured":
            raise ValueError(
                "برای این عادت هنوز برنامه هفتگی تنظیم نشده است."
            )
        if status_code == "not_scheduled_today":
            raise ValueError(
                "امروز روز انجام این عادت نیست."
            )
        if status_code == "upcoming":
            start_time = schedule_status.get("start_time")
            raise ValueError(
                f"زمان شروع این عادت هنوز نرسیده است. "
                f"شروع برنامه از ساعت {start_time} است."
            )
        if status_code == "expired":
            raise ValueError(
                "بازه زمانی ثبت فعالیت این عادت به پایان رسیده است."
            )
        raise ValueError(
            "در حال حاضر امکان ثبت فعالیت برای این عادت وجود ندارد."
        )
    return {
        "id": str(habit_id),
        "title": title,
    }


def _prepare_activity_measurement(activity_type, data):
    """
Validate values based on the activity tracking mode.

Duration input is provided in minutes and stored in seconds.

Count/quantity input uses the activity type's default unit.

Boolean activities are represented by a completed record.
"""
    tracking_mode = activity_type["tracking_mode"]
    default_unit = activity_type["default_unit"]
    if tracking_mode == "duration":
        if "duration_minutes" not in data:
            raise ValueError(
                "مدت فعالیت الزامی است."
            )
        duration_minutes = _parse_positive_decimal(
            data["duration_minutes"],
            "مدت فعالیت",
        )
        seconds = duration_minutes * Decimal("60")
        if seconds != seconds.to_integral_value():
            raise ValueError(
                "مدت فعالیت باید به ثانیه کامل قابل تبدیل باشد."
            )
        duration_seconds = int(seconds)
        if duration_seconds > 2147483647:
            raise ValueError(
                "مدت فعالیت بیش از حد مجاز است."
            )
        if "quantity" in data or "unit" in data:
            raise ValueError(
                "فعالیت زمان‌محور نمی‌تواند مقدار عددی یا واحد داشته باشد."
            )
        return {
            "duration_seconds": duration_seconds,
            "quantity": None,
            "unit": None,
        }
    if tracking_mode in ("count", "quantity"):
        if "duration_minutes" in data:
            raise ValueError(
                "فعالیت تعدادی نمی‌تواند مدت زمان داشته باشد."
            )
        quantity = _parse_positive_decimal(
            data.get("quantity"),
            "مقدار فعالیت",
        )
        if quantity.as_tuple().exponent < -2:
            raise ValueError(
                "مقدار فعالیت حداکثر دو رقم اعشار می‌تواند داشته باشد."
            )
        unit = str(
            data.get("unit") or default_unit or ""
        ).strip()
        if not unit:
            raise ValueError(
                "واحد فعالیت الزامی است."
            )
        if unit != default_unit:
            raise ValueError(
                f"واحد فعالیت باید {default_unit} باشد."
            )
        return {
            "duration_seconds": None,
            "quantity": quantity,
            "unit": unit,
        }
    if tracking_mode == "boolean":
        if data.get("completed") is not True:
            raise ValueError(
                "برای ثبت این فعالیت، انجام‌شدن آن باید تأیید شود."
            )
        if any(
            field in data
            for field in ("duration_minutes", "quantity", "unit")
        ):
            raise ValueError(
                "فعالیت Boolean به مقدار عددی یا مدت زمان نیاز ندارد."
            )
        return {
            "duration_seconds": None,
            "quantity": None,
            "unit": None,
        }
    raise ValueError(
        "نوع اندازه‌گیری فعالیت پشتیبانی نمی‌شود."
    )


def _is_daily_goal_completed(
    *,
    user_id,
    habit_id,
    local_date,
):
    """
Check whether today's completed activities have reached

the active daily goal of a habit.

Pending verification records are included, matching

the existing dashboard and heatmap calculations.

Immediate rewards are supported for:

- increase

- maintain

- boolean

Decrease and avoid goals require end-of-day evaluation.
"""
    with connection.cursor() as cursor:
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
        (
            goal_direction,
            tracking_mode,
            target_value,
            goal_unit,
        ) = goal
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
""",
            [
                user_id,
                habit_id,
                local_date,
            ],
        )
        activity = cursor.fetchone()
    (
        completed_count,
        duration_seconds,
        quantity,
        recorded_unit,
    ) = activity
    completed_count = int(completed_count)
    target_value = float(target_value)
    # Boolean goals are completed by explicitly
    # recording the activity as completed.
    if tracking_mode == "boolean":
        return (
            completed_count > 0
            and completed_count >= target_value
        )
    # These directions need end-of-day evaluation.
    # Awarding immediately could reward an incomplete day.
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
        current_value = float(duration_seconds) / factor
    elif tracking_mode in ("count", "quantity"):
        if recorded_unit != goal_unit:
            return False
        current_value = float(quantity)
    else:
        return False
    return current_value >= target_value


@transaction.atomic
def create_activity_record(user_id, data):
    """
Create a completed manual activity for the authenticated user.

verification_status defaults to pending in the database.

Dashboard calculations include all verification statuses.
"""
    user_id = _parse_uuid(user_id, "user_id")
    if not isinstance(data, dict):
        raise ValueError(
            "اطلاعات فعالیت معتبر نیست."
        )
    activity_type_id = _parse_uuid(
        data.get("activity_type_id"),
        "activity_type_id",
    )
    habit_id = data.get("habit_id")
    if habit_id:
        habit_id = _parse_uuid(
            habit_id,
            "habit_id",
        )
    outcome = data.get("outcome", "neutral")
    if outcome not in ALLOWED_OUTCOMES:
        raise ValueError(
            "نتیجه فعالیت معتبر نیست."
        )
    note = data.get("note")
    if note is not None:
        note = str(note).strip() or None
    activity_type = _get_activity_type(
        activity_type_id
    )
    today = _get_user_today(user_id)
    habit = None
    if habit_id:
        habit = _get_user_habit(
            user_id=user_id,
            habit_id=habit_id,
            activity_type_id=activity_type_id,
            today=today,
        )
    # Lock this habit to serialize simultaneous activity
    # registrations and prevent duplicate daily rewards.
    if habit_id:
        with connection.cursor() as cursor:
            cursor.execute(
                """
SELECT id

FROM public.habits

WHERE id = %s

  AND user_id = %s

FOR UPDATE
""",
                [habit_id, user_id],
            )
            if cursor.fetchone() is None:
                raise ValueError(
                    "عادت انتخاب‌شده یافت نشد."
                )
    measurement = _prepare_activity_measurement(
        activity_type=activity_type,
        data=data,
    )
    title = str(
        data.get("title")
        or (habit["title"] if habit else activity_type["name"])
    ).strip()
    if not title:
        raise ValueError(
            "عنوان فعالیت نمی‌تواند خالی باشد."
        )
    if len(title) > 150:
        raise ValueError(
            "عنوان فعالیت حداکثر ۱۵۰ کاراکتر است."
        )
    with connection.cursor() as cursor:
        cursor.execute(
            """
INSERT INTO public.activity_records (

    user_id,

    habit_id,

    activity_type_id,

    title,

    duration_seconds,

    quantity,

    unit,

    outcome,

    source,

    status,

    verification_status,

    note,

    local_date

)

VALUES (

    %s, %s, %s, %s,

    %s, %s, %s, %s,

    'manual',

    'completed',

    'pending',

    %s,

    %s

)

RETURNING id, created_at
""",
            [
                user_id,
                habit_id,
                activity_type_id,
                title,
                measurement["duration_seconds"],
                measurement["quantity"],
                measurement["unit"],
                outcome,
                note,
                today,
            ],
        )
        record_id, created_at = cursor.fetchone()
    daily_goal_completed = False
    daily_goal_xp = 0
    streak_result = None
    if habit_id:
        daily_goal_completed = _is_daily_goal_completed(
            user_id=user_id,
            habit_id=habit_id,
            local_date=today,
        )
    if daily_goal_completed:
        daily_goal_xp = award_daily_goal_reward(
            user_id=user_id,
            habit_id=habit_id,
            local_date=today,
            habit_title=habit["title"],
        )
        # Update streak immediately after daily goal completion.
        streak_result = register_daily_goal_streak(
            user_id=user_id,
            local_date=today,
            activity_created_at=created_at,
        )
    return {
        "id": str(record_id),
        "habit_id": habit_id,
        "activity_type": activity_type,
        "title": title,
        "tracking_mode": activity_type["tracking_mode"],
        "duration_seconds": measurement["duration_seconds"],
        "quantity": (
            float(measurement["quantity"])
            if measurement["quantity"] is not None
            else None
        ),
        "unit": measurement["unit"],
        "outcome": outcome,
        "source": "manual",
        "status": "completed",
        "verification_status": "pending",
        "note": note,
        "local_date": today.isoformat(),
        "created_at": created_at.isoformat(),
        "daily_goal_completed": daily_goal_completed,
        "streak": (
            streak_result["streak"]
            if streak_result
            else None
        ),
        "streak_length": (
            streak_result["streak_length"]
            if streak_result
            else None
        ),
        "xp": {
            "daily_goal": daily_goal_xp,
            "streak_bonus": (
                streak_result["streak_bonus_xp"]
                if streak_result
                else 0
            ),
            "total": (
                daily_goal_xp
                + (
                    streak_result["streak_bonus_xp"]
                    if streak_result
                    else 0
                )
            ),
        },
    }
