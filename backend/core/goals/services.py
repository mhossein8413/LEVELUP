from datetime import date, time, timedelta
from decimal import Decimal, InvalidOperation
from uuid import UUID
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
from django.utils import timezone
from django.db import connection, transaction

ALLOWED_REMINDER_CHANNELS = {
    "push",
    "email",
}

ALLOWED_GOAL_DIRECTIONS = {
    "increase",
    "decrease",
    "avoid",
    "maintain",
}

ALLOWED_VISIBILITIES = {
    "private",
    "friends",
    "public",
}

ALLOWED_PERIODS = {
    "daily",
    "weekly",
    "monthly",
}

ALLOWED_STATUSES = {
    "active",
    "paused",
    "completed",
    "cancelled",
}


def _parse_uuid(value, field_name):
    try:
        return str(UUID(str(value)))
    except (ValueError, TypeError, AttributeError):
        raise ValueError(
            f"{field_name} باید یک UUID معتبر باشد."
        )


def _parse_date(value, field_name, required=False):
    if value is None or value == "":
        if required:
            raise ValueError(
                f"فیلد {field_name} الزامی است."
            )
        return None

    try:
        return date.fromisoformat(str(value))
    except (ValueError, TypeError):
        raise ValueError(
            f"فرمت {field_name} معتبر نیست. فرمت مورد انتظار YYYY-MM-DD است."
        )


def _parse_target_value(value):
    if value is None or isinstance(value, bool):
        raise ValueError("مقدار هدف معتبر نیست.")

    try:
        target = Decimal(str(value))
    except (InvalidOperation, ValueError, TypeError):
        raise ValueError("مقدار هدف باید عددی باشد.")

    if not target.is_finite() or target < 0:
        raise ValueError("مقدار هدف باید عددی غیرمنفی باشد.")

    return target


def get_active_activity_types(category_id=None):
    """
    Return active activity types and their categories.
    """

    query = """
        SELECT
            at.id,
            at.category_id,
            at.name,
            at.tracking_mode,
            at.default_unit,
            at.description,
            ac.name AS category_name,
            ac.icon AS category_icon
        FROM public.activity_types AS at
        INNER JOIN public.activity_categories AS ac
            ON ac.id = at.category_id
        WHERE at.is_active = TRUE
          AND ac.is_active = TRUE
    """

    params = []

    if category_id:
        category_id = _parse_uuid(
            category_id,
            "category_id"
        )

        query += """
            AND at.category_id = %s
        """

        params.append(category_id)

    query += """
        ORDER BY ac.name, at.name
    """

    with connection.cursor() as cursor:
        cursor.execute(query, params)
        rows = cursor.fetchall()

    return [
        {
            "id": str(row[0]),
            "category": {
                "id": str(row[1]),
                "name": row[6],
                "icon": row[7],
            },
            "name": row[2],
            "tracking_mode": row[3],
            "default_unit": row[4],
            "description": row[5],
        }
        for row in rows
    ]


def get_user_habits(user_id, status=None):
    """
    Return habits belonging to the authenticated user.
    All goal versions are included.
    """

    user_id = _parse_uuid(user_id, "user_id")

    query = """
        SELECT
            h.id,
            h.activity_type_id,
            h.title,
            h.description,
            h.goal_direction,
            h.visibility,
            h.start_date,
            h.end_date,
            h.status,
            h.created_at,
            h.updated_at,

            at.name AS activity_type_name,
            at.tracking_mode,
            at.default_unit,

            ac.id AS category_id,
            ac.name AS category_name,
            ac.icon AS category_icon

        FROM public.habits AS h

        INNER JOIN public.activity_types AS at
            ON at.id = h.activity_type_id

        INNER JOIN public.activity_categories AS ac
            ON ac.id = at.category_id

        WHERE h.user_id = %s
    """

    params = [user_id]

    if status is not None:
        if status not in ALLOWED_STATUSES:
            raise ValueError("وضعیت عادت معتبر نیست.")

        query += """
            AND h.status = %s
        """

        params.append(status)

    query += """
        ORDER BY h.created_at DESC
    """

    with connection.cursor() as cursor:
        cursor.execute(query, params)
        rows = cursor.fetchall()

    habits = {}

    for row in rows:
        habit_id = str(row[0])

        habits[habit_id] = {
            "id": habit_id,
            "title": row[2],
            "description": row[3],
            "goal_direction": row[4],
            "visibility": row[5],
            "start_date": row[6].isoformat(),
            "end_date": (
                row[7].isoformat()
                if row[7]
                else None
            ),
            "status": row[8],
            "created_at": row[9].isoformat(),
            "updated_at": row[10].isoformat(),

            "activity_type": {
                "id": str(row[1]),
                "name": row[11],
                "tracking_mode": row[12],
                "default_unit": row[13],
            },

            "category": {
                "id": str(row[14]),
                "name": row[15],
                "icon": row[16],
            },

            "goals": [],
        }

    if not habits:
        return []

    habit_ids = list(habits.keys())

    placeholders = ", ".join(
        ["%s"] * len(habit_ids)
    )

    goals_query = f"""
        SELECT
            id,
            habit_id,
            period_type,
            target_value,
            unit,
            valid_from,
            valid_to
        FROM public.habit_goals
        WHERE habit_id IN ({placeholders})
        ORDER BY valid_from DESC
    """

    with connection.cursor() as cursor:
        cursor.execute(goals_query, habit_ids)
        goal_rows = cursor.fetchall()

    for row in goal_rows:
        habit_id = str(row[1])

        habits[habit_id]["goals"].append(
            {
                "id": str(row[0]),
                "period_type": row[2],
                "target_value": float(row[3]),
                "unit": row[4],
                "valid_from": row[5].isoformat(),
                "valid_to": (
                    row[6].isoformat()
                    if row[6]
                    else None
                ),
            }
        )

    return list(habits.values())


def create_habit(user_id, data):
    """
    Create a habit and its initial goals atomically.
    """

    user_id = _parse_uuid(user_id, "user_id")

    if not isinstance(data, dict):
        raise ValueError("اطلاعات عادت معتبر نیست.")

    activity_type_id = _parse_uuid(
        data.get("activity_type_id"),
        "activity_type_id"
    )

    title = str(data.get("title") or "").strip()

    if not title:
        raise ValueError("عنوان عادت الزامی است.")

    if len(title) > 150:
        raise ValueError("عنوان عادت حداکثر ۱۵۰ کاراکتر است.")

    description = data.get("description") or None

    if description is not None:
        description = str(description).strip() or None

    goal_direction = data.get(
        "goal_direction",
        "increase"
    )

    if goal_direction not in ALLOWED_GOAL_DIRECTIONS:
        raise ValueError("جهت هدف معتبر نیست.")

    visibility = data.get("visibility", "private")

    if visibility not in ALLOWED_VISIBILITIES:
        raise ValueError("سطح دسترسی عادت معتبر نیست.")

    start_date = _parse_date(
        data.get("start_date"),
        "start_date",
        required=True
    )

    end_date = _parse_date(
        data.get("end_date"),
        "end_date"
    )

    if end_date and end_date < start_date:
        raise ValueError(
            "تاریخ پایان نمی‌تواند قبل از تاریخ شروع باشد."
        )

    goals_data = data.get("goals")

    if not isinstance(goals_data, list) or not goals_data:
        raise ValueError(
            "حداقل یک هدف برای عادت باید تعریف شود."
        )

    # Validate activity type
    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT
                tracking_mode,
                default_unit
            FROM public.activity_types AS at
            INNER JOIN public.activity_categories AS ac
                ON ac.id = at.category_id
            WHERE at.id = %s
              AND at.is_active = TRUE
              AND ac.is_active = TRUE
            """,
            [activity_type_id]
        )

        activity_type = cursor.fetchone()

    if activity_type is None:
        raise ValueError(
            "نوع فعالیت انتخاب‌شده وجود ندارد یا غیرفعال است."
        )

    tracking_mode, default_unit = activity_type

    # Validate initial goals
    validated_goals = []
    used_periods = set()

    for goal in goals_data:
        if not isinstance(goal, dict):
            raise ValueError("ساختار هدف معتبر نیست.")

        period_type = goal.get("period_type")

        if period_type not in ALLOWED_PERIODS:
            raise ValueError("دوره هدف معتبر نیست.")

        if period_type in used_periods:
            raise ValueError(
                f"برای دوره {period_type} بیش از یک هدف ارسال شده است."
            )

        used_periods.add(period_type)

        target_value = _parse_target_value(
            goal.get("target_value")
        )

        goal_unit = goal.get("unit")

        if tracking_mode == "boolean":
            if goal_unit not in (None, ""):
                raise ValueError(
                    "برای فعالیت‌های Boolean نباید واحد تعریف شود."
                )

            goal_unit = None

        else:
            goal_unit = (
                str(goal_unit).strip()
                if goal_unit
                else default_unit
            )

            if not goal_unit:
                raise ValueError(
                    "واحد اندازه‌گیری هدف الزامی است."
                )

            if goal_unit != default_unit:
                raise ValueError(
                    f"واحد هدف باید با واحد پیش‌فرض فعالیت ({default_unit}) یکسان باشد."
                )

        valid_from = _parse_date(
            goal.get("valid_from") or start_date,
            "valid_from",
            required=True
        )

        valid_to = _parse_date(
            goal.get("valid_to"),
            "valid_to"
        )

        if valid_from < start_date:
            raise ValueError(
                "تاریخ شروع هدف نمی‌تواند قبل از شروع عادت باشد."
            )

        if valid_to and valid_to < valid_from:
            raise ValueError(
                "تاریخ پایان هدف نمی‌تواند قبل از تاریخ شروع آن باشد."
            )

        if end_date and valid_from > end_date:
            raise ValueError(
                "تاریخ شروع هدف نمی‌تواند بعد از پایان عادت باشد."
            )

        validated_goals.append(
            {
                "period_type": period_type,
                "target_value": target_value,
                "unit": goal_unit,
                "valid_from": valid_from,
                "valid_to": valid_to,
            }
        )

    # Atomic insert: habit and initial goals
    with transaction.atomic():
        with connection.cursor() as cursor:
            cursor.execute(
                """
                INSERT INTO public.habits (
                    user_id,
                    activity_type_id,
                    title,
                    description,
                    goal_direction,
                    visibility,
                    start_date,
                    end_date,
                    status
                )
                VALUES (
                    %s, %s, %s, %s, %s,
                    %s, %s, %s, 'active'
                )
                RETURNING id
                """,
                [
                    user_id,
                    activity_type_id,
                    title,
                    description,
                    goal_direction,
                    visibility,
                    start_date,
                    end_date,
                ]
            )

            habit_id = str(cursor.fetchone()[0])

            for goal in validated_goals:
                cursor.execute(
                    """
                    INSERT INTO public.habit_goals (
                        habit_id,
                        period_type,
                        target_value,
                        unit,
                        valid_from,
                        valid_to
                    )
                    VALUES (%s, %s, %s, %s, %s, %s)
                    """,
                    [
                        habit_id,
                        goal["period_type"],
                        goal["target_value"],
                        goal["unit"],
                        goal["valid_from"],
                        goal["valid_to"],
                    ]
                )

    created_habits = get_user_habits(user_id)

    for habit in created_habits:
        if habit["id"] == habit_id:
            return habit

    raise RuntimeError(
        "عادت ایجاد شد اما بازیابی اطلاعات آن ناموفق بود."
    )

def update_habit(user_id, habit_id, data):
    """
    Update editable fields of a habit owned by the authenticated user.

    Activity type and date range are intentionally not editable here,
    because they affect activity history and goal validity.
    """

    user_id = _parse_uuid(user_id, "user_id")
    habit_id = _parse_uuid(habit_id, "habit_id")

    if not isinstance(data, dict):
        raise ValueError("اطلاعات ارسالی معتبر نیست.")

    editable_fields = {
        "title",
        "description",
        "goal_direction",
        "visibility",
        "status",
    }

    if not data:
        raise ValueError("حداقل یک فیلد برای ویرایش ارسال کن.")

    unknown_fields = set(data.keys()) - editable_fields

    if unknown_fields:
        raise ValueError(
            "فیلدهای زیر قابل ویرایش نیستند: "
            + ", ".join(sorted(unknown_fields))
        )

    updates = {}

    # Validate title
    if "title" in data:
        title = data["title"]

        if not isinstance(title, str):
            raise ValueError("عنوان عادت باید متن باشد.")

        title = title.strip()

        if not title:
            raise ValueError("عنوان عادت نمی‌تواند خالی باشد.")

        if len(title) > 150:
            raise ValueError(
                "عنوان عادت حداکثر ۱۵۰ کاراکتر است."
            )

        updates["title"] = title

    # Validate description
    if "description" in data:
        description = data["description"]

        if description is not None and not isinstance(
            description, str
        ):
            raise ValueError("توضیحات عادت باید متن باشد.")

        updates["description"] = (
            description.strip() or None
            if description is not None
            else None
        )

    # Validate goal direction
    if "goal_direction" in data:
        goal_direction = data["goal_direction"]

        if (
            not isinstance(goal_direction, str)
            or goal_direction not in ALLOWED_GOAL_DIRECTIONS
        ):
            raise ValueError("جهت هدف معتبر نیست.")

        updates["goal_direction"] = goal_direction

    # Validate visibility
    if "visibility" in data:
        visibility = data["visibility"]

        if (
            not isinstance(visibility, str)
            or visibility not in ALLOWED_VISIBILITIES
        ):
            raise ValueError("سطح دسترسی عادت معتبر نیست.")

        updates["visibility"] = visibility

    # Validate requested status
    if "status" in data:
        requested_status = data["status"]

        if (
            not isinstance(requested_status, str)
            or requested_status not in ALLOWED_STATUSES
        ):
            raise ValueError("وضعیت عادت معتبر نیست.")

        updates["status"] = requested_status

    # Lock the habit row to prevent conflicting updates.
    with transaction.atomic():
        with connection.cursor() as cursor:
            cursor.execute(
                """
                SELECT status
                FROM public.habits
                WHERE id = %s
                  AND user_id = %s
                FOR UPDATE
                """,
                [habit_id, user_id],
            )

            row = cursor.fetchone()

            if row is None:
                return None

            current_status = row[0]

            # Allowed status transitions
            allowed_transitions = {
                "active": {
                    "active",
                    "paused",
                    "completed",
                    "cancelled",
                },
                "paused": {
                    "paused",
                    "active",
                    "completed",
                    "cancelled",
                },
                "completed": {"completed"},
                "cancelled": {"cancelled"},
            }

            if "status" in updates:
                if updates["status"] not in allowed_transitions[
                    current_status
                ]:
                    raise ValueError(
                        "تغییر وضعیت از "
                        f"{current_status} به {updates['status']} "
                        "مجاز نیست."
                    )

            # Build UPDATE query only from whitelisted fields.
            set_clause = ", ".join(
                f"{column} = %s"
                for column in updates
            )

            values = list(updates.values())

            cursor.execute(
                f"""
                UPDATE public.habits
                SET {set_clause}
                WHERE id = %s
                  AND user_id = %s
                """,
                values + [habit_id, user_id],
            )

    # Return the updated habit with its goals.
    updated_habits = get_user_habits(user_id)

    for habit in updated_habits:
        if habit["id"] == habit_id:
            return habit

    return None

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


def update_habit_goals(user_id, habit_id, data):
    """
    Update one or more goal periods while preserving previous versions.

    A previous version is closed on the day before the new version starts.
    If a goal is changed again on the same day, the current day's version
    is updated because the database stores dates, not timestamps.
    """

    user_id = _parse_uuid(user_id, "user_id")
    habit_id = _parse_uuid(habit_id, "habit_id")

    if not isinstance(data, dict):
        raise ValueError("اطلاعات ارسالی معتبر نیست.")

    unknown_fields = set(data.keys()) - {"goals"}

    if unknown_fields:
        raise ValueError(
            "فقط فیلد goals در این درخواست مجاز است."
        )

    goals_data = data.get("goals")

    if not isinstance(goals_data, list) or not goals_data:
        raise ValueError(
            "حداقل یک هدف برای ویرایش ارسال کن."
        )

    today = _get_user_today(user_id)

    # Validate all incoming goals before modifying the database.
    validated_goals = []
    used_periods = set()

    for goal in goals_data:
        if not isinstance(goal, dict):
            raise ValueError("ساختار هدف معتبر نیست.")

        allowed_fields = {
            "period_type",
            "target_value",
            "unit",
        }

        if set(goal.keys()) - allowed_fields:
            raise ValueError(
                "فیلدهای ارسالی هدف معتبر نیستند."
            )

        period_type = goal.get("period_type")

        if period_type not in ALLOWED_PERIODS:
            raise ValueError("دوره هدف معتبر نیست.")

        if period_type in used_periods:
            raise ValueError(
                f"برای دوره {period_type} بیش از یک هدف ارسال شده است."
            )

        used_periods.add(period_type)

        target_value = _parse_target_value(
            goal.get("target_value")
        )

        validated_goals.append(
            {
                "period_type": period_type,
                "target_value": target_value,
                "unit": goal.get("unit"),
            }
        )

    with transaction.atomic():
        # Lock the habit and retrieve its measurement configuration.
        with connection.cursor() as cursor:
            cursor.execute(
                """
                SELECT
                    h.status,
                    h.start_date,
                    h.end_date,
                    at.tracking_mode,
                    at.default_unit
                FROM public.habits AS h
                INNER JOIN public.activity_types AS at
                    ON at.id = h.activity_type_id
                WHERE h.id = %s
                  AND h.user_id = %s
                FOR UPDATE OF h
                """,
                [habit_id, user_id],
            )

            habit_row = cursor.fetchone()

        if habit_row is None:
            return None

        (
            habit_status,
            start_date,
            end_date,
            tracking_mode,
            default_unit,
        ) = habit_row

        if habit_status not in ("active", "paused"):
            raise ValueError(
                "برای عادت تکمیل‌شده یا لغوشده نمی‌توان هدف جدید تعریف کرد."
            )

        if today < start_date:
            raise ValueError(
                "تاریخ شروع عادت هنوز نرسیده است."
            )

        if end_date and today > end_date:
            raise ValueError(
                "مهلت این عادت به پایان رسیده است."
            )

        # Validate units according to the activity tracking mode.
        for goal in validated_goals:
            requested_unit = goal["unit"]

            if tracking_mode == "boolean":
                if requested_unit not in (None, ""):
                    raise ValueError(
                        "برای فعالیت‌های Boolean نباید واحد تعریف شود."
                    )

                goal["unit"] = None

            else:
                if not default_unit:
                    raise ValueError(
                        "واحد پیش‌فرض نوع فعالیت مشخص نیست."
                    )

                if requested_unit in (None, ""):
                    goal["unit"] = default_unit
                else:
                    requested_unit = str(requested_unit).strip()

                    if requested_unit != default_unit:
                        raise ValueError(
                            f"واحد هدف باید {default_unit} باشد."
                        )

                    goal["unit"] = requested_unit

        # Update each requested goal period.
        with connection.cursor() as cursor:
            for goal in validated_goals:
                period_type = goal["period_type"]
                target_value = goal["target_value"]
                goal_unit = goal["unit"]

                # Lock all versions of this goal period.
                cursor.execute(
                    """
                    SELECT
                        id,
                        valid_from,
                        valid_to
                    FROM public.habit_goals
                    WHERE habit_id = %s
                      AND period_type = %s
                    ORDER BY valid_from
                    FOR UPDATE
                    """,
                    [habit_id, period_type],
                )

                versions = cursor.fetchall()

                current_versions = [
                    version
                    for version in versions
                    if version[1] <= today
                    and (
                        version[2] is None
                        or version[2] >= today
                    )
                ]

                if len(current_versions) > 1:
                    raise RuntimeError(
                        "چند نسخه فعال برای یک دوره هدف پیدا شد."
                    )

                future_versions = [
                    version
                    for version in versions
                    if version[1] > today
                ]

                next_valid_from = (
                    min(
                        version[1]
                        for version in future_versions
                    )
                    if future_versions
                    else None
                )

                # If today's version already exists, update it in place.
                if current_versions:
                    current_version = current_versions[0]

                    if current_version[1] == today:
                        cursor.execute(
                            """
                            UPDATE public.habit_goals
                            SET
                                target_value = %s,
                                unit = %s
                            WHERE id = %s
                            """,
                            [
                                target_value,
                                goal_unit,
                                current_version[0],
                            ],
                        )
                        continue

                    # Close the previous version before creating a new one.
                    cursor.execute(
                        """
                        UPDATE public.habit_goals
                        SET valid_to = %s
                        WHERE id = %s
                        """,
                        [
                            today - timedelta(days=1),
                            current_version[0],
                        ],
                    )

                # Do not overlap a previously scheduled future version.
                new_valid_to = (
                    next_valid_from - timedelta(days=1)
                    if next_valid_from
                    else None
                )

                cursor.execute(
                    """
                    INSERT INTO public.habit_goals (
                        habit_id,
                        period_type,
                        target_value,
                        unit,
                        valid_from,
                        valid_to
                    )
                    VALUES (%s, %s, %s, %s, %s, %s)
                    """,
                    [
                        habit_id,
                        period_type,
                        target_value,
                        goal_unit,
                        today,
                        new_valid_to,
                    ],
                )

    # Return the complete updated habit and all goal versions.
    updated_habits = get_user_habits(user_id)

    for habit in updated_habits:
        if habit["id"] == habit_id:
            return habit

    return None

def _parse_schedule_time(value, field_name):
    """
    Parse a local time string such as 08:30 or 08:30:00.
    """

    if not isinstance(value, str) or not value.strip():
        raise ValueError(
            f"فیلد {field_name} الزامی است."
        )

    try:
        parsed_time = time.fromisoformat(value.strip())
    except ValueError:
        raise ValueError(
            f"فرمت {field_name} معتبر نیست. "
            "فرمت مورد انتظار HH:MM است."
        )

    if parsed_time.tzinfo is not None:
        raise ValueError(
            f"فیلد {field_name} نباید منطقه زمانی داشته باشد."
        )

    return parsed_time


def _format_schedule_time(value):
    if value is None:
        return None

    if value.second == 0 and value.microsecond == 0:
        return value.strftime("%H:%M")

    return value.strftime("%H:%M:%S")


def _get_schedule_data(cursor, habit_id):
    """
    Retrieve all schedule entries for a habit.
    """

    cursor.execute(
        """
        SELECT
            id,
            weekday,
            start_time,
            end_time,
            is_active
        FROM public.habit_schedules
        WHERE habit_id = %s
        ORDER BY weekday, start_time, id
        """,
        [habit_id],
    )

    rows = cursor.fetchall()

    return {
        "habit_id": str(habit_id),
        "schedules": [
            {
                "id": str(row[0]),
                "weekday": row[1],
                "start_time": _format_schedule_time(row[2]),
                "end_time": _format_schedule_time(row[3]),
                "is_active": row[4],
            }
            for row in rows
        ],
    }


def get_habit_schedule_status(
    user_id,
    habit_id,
    current_datetime=None,
):
    """
    Determine whether a user can log activity for a habit
    based on its active weekly schedule.

    Weekday mapping:
        0 = Saturday
        1 = Sunday
        2 = Monday
        3 = Tuesday
        4 = Wednesday
        5 = Thursday
        6 = Friday

    Status values:
        not_active
        not_configured
        not_scheduled_today
        upcoming
        available
        expired
    """

    user_id = _parse_uuid(user_id, "user_id")
    habit_id = _parse_uuid(habit_id, "habit_id")

    # 1. Retrieve habit status and user's timezone.
    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT
                h.status,
                COALESCE(
                    NULLIF(BTRIM(p.timezone), ''),
                    'UTC'
                ) AS timezone
            FROM public.habits AS h
            LEFT JOIN public.user_profiles AS p
                ON p.user_id = h.user_id
            WHERE h.id = %s
              AND h.user_id = %s
            """,
            [habit_id, user_id],
        )

        habit_row = cursor.fetchone()

        if habit_row is None:
            return None

        habit_status, timezone_name = habit_row

    # 2. Resolve the user's timezone.
    try:
        user_timezone = ZoneInfo(timezone_name)
    except (ZoneInfoNotFoundError, ValueError):
        user_timezone = ZoneInfo("UTC")
        timezone_name = "UTC"

    # 3. Get the current local datetime.
    now = current_datetime or timezone.now()

    if timezone.is_naive(now):
        now = timezone.make_aware(
            now,
            user_timezone,
        )
    else:
        now = now.astimezone(user_timezone)

    # 4. Inactive habits cannot receive new activities.
    if habit_status != "active":
        return {
            "habit_id": habit_id,
            "is_scheduled": False,
            "is_scheduled_today": False,
            "can_log_activity": False,
            "status": "not_active",
            "start_time": None,
            "end_time": None,
            "timezone": timezone_name,
        }

    # 5. Retrieve active schedule entries.
    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT
                weekday,
                start_time,
                end_time
            FROM public.habit_schedules
            WHERE habit_id = %s
              AND is_active = TRUE
            ORDER BY weekday, start_time
            """,
            [habit_id],
        )

        schedules = cursor.fetchall()

    # 6. No active weekly schedule exists.
    if not schedules:
        return {
            "habit_id": habit_id,
            "is_scheduled": False,
            "is_scheduled_today": False,
            "can_log_activity": False,
            "status": "not_configured",
            "start_time": None,
            "end_time": None,
            "timezone": timezone_name,
        }

    # Python weekday:
    # Monday = 0 ... Sunday = 6
    #
    # Project weekday:
    # Saturday = 0 ... Friday = 6
    today_weekday = (now.weekday() + 2) % 7

    # 7. Select today's active schedule entries.
    today_schedules = [
        schedule
        for schedule in schedules
        if schedule[0] == today_weekday
    ]

    if not today_schedules:
        return {
            "habit_id": habit_id,
            "is_scheduled": True,
            "is_scheduled_today": False,
            "can_log_activity": False,
            "status": "not_scheduled_today",
            "start_time": None,
            "end_time": None,
            "timezone": timezone_name,
        }

    # 8. Evaluate today's time slots.
    upcoming_slots = []
    expired_slots = []

    for _, start_time, end_time in today_schedules:

        start_at = now.replace(
            hour=start_time.hour,
            minute=start_time.minute,
            second=start_time.second,
            microsecond=0,
        )

        end_at = None

        if end_time is not None:
            end_at = now.replace(
                hour=end_time.hour,
                minute=end_time.minute,
                second=end_time.second,
                microsecond=0,
            )

            # Support time slots that cross midnight.
            if end_at <= start_at:
                end_at += timedelta(days=1)

        # Activity is allowed from start time until
        # the configured end time.
        if (
            now >= start_at
            and (
                end_at is None
                or now < end_at
            )
        ):
            return {
                "habit_id": habit_id,
                "is_scheduled": True,
                "is_scheduled_today": True,
                "can_log_activity": True,
                "status": "available",
                "start_time": start_time.strftime("%H:%M"),
                "end_time": (
                    end_time.strftime("%H:%M")
                    if end_time
                    else None
                ),
                "timezone": timezone_name,
            }

        if now < start_at:
            upcoming_slots.append(
                (start_at, start_time, end_time)
            )
        else:
            expired_slots.append(
                (start_at, start_time, end_time)
            )

    # 9. There is another scheduled time slot later today.
    if upcoming_slots:
        next_slot = min(
            upcoming_slots,
            key=lambda item: item[0],
        )

        return {
            "habit_id": habit_id,
            "is_scheduled": True,
            "is_scheduled_today": True,
            "can_log_activity": False,
            "status": "upcoming",
            "start_time": next_slot[1].strftime("%H:%M"),
            "end_time": (
                next_slot[2].strftime("%H:%M")
                if next_slot[2]
                else None
            ),
            "timezone": timezone_name,
        }

    # 10. All scheduled time slots have expired.
    latest_slot = max(
        expired_slots,
        key=lambda item: item[0],
    )

    return {
        "habit_id": habit_id,
        "is_scheduled": True,
        "is_scheduled_today": True,
        "can_log_activity": False,
        "status": "expired",
        "start_time": latest_slot[1].strftime("%H:%M"),
        "end_time": (
            latest_slot[2].strftime("%H:%M")
            if latest_slot[2]
            else None
        ),
        "timezone": timezone_name,
    }

def get_habit_schedule(user_id, habit_id):
    """
    Get weekly schedule of a habit owned by the authenticated user.
    """

    user_id = _parse_uuid(user_id, "user_id")
    habit_id = _parse_uuid(habit_id, "habit_id")

    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT id
            FROM public.habits
            WHERE id = %s
              AND user_id = %s
            """,
            [habit_id, user_id],
        )

        if cursor.fetchone() is None:
            return None

        return _get_schedule_data(cursor, habit_id)


def replace_habit_schedule(user_id, habit_id, data):
    """
    Replace the complete weekly schedule of a habit.

    An empty schedules list removes all schedule entries.
    Multiple time slots per weekday are supported.
    """

    user_id = _parse_uuid(user_id, "user_id")
    habit_id = _parse_uuid(habit_id, "habit_id")

    if not isinstance(data, dict):
        raise ValueError("اطلاعات ارسالی معتبر نیست.")

    if set(data.keys()) != {"schedules"}:
        raise ValueError(
            "فقط فیلد schedules در این درخواست مجاز است."
        )

    schedules_data = data.get("schedules")

    if not isinstance(schedules_data, list):
        raise ValueError(
            "فیلد schedules باید یک لیست باشد."
        )

    validated_schedules = []
    used_slots = set()

    # Validate all schedule entries before changing the database.
    for item in schedules_data:

        if not isinstance(item, dict):
            raise ValueError(
                "ساختار یکی از برنامه‌های هفتگی معتبر نیست."
            )

        allowed_fields = {
            "weekday",
            "start_time",
            "end_time",
            "is_active",
        }

        if set(item.keys()) - allowed_fields:
            raise ValueError(
                "فیلدهای ارسالی برنامه هفتگی معتبر نیستند."
            )

        weekday = item.get("weekday")

        if (
            isinstance(weekday, bool)
            or not isinstance(weekday, int)
            or not 0 <= weekday <= 6
        ):
            raise ValueError(
                "روز هفته باید عددی بین ۰ تا ۶ باشد."
            )

        start_time = _parse_schedule_time(
            item.get("start_time"),
            "start_time",
        )

        end_time_value = item.get("end_time")

        end_time = (
            _parse_schedule_time(
                end_time_value,
                "end_time",
            )
            if end_time_value not in (None, "")
            else None
        )

        if end_time is not None and end_time == start_time:
            raise ValueError(
                "ساعت پایان نمی‌تواند با ساعت شروع برابر باشد."
            )

        is_active = item.get("is_active", True)

        if not isinstance(is_active, bool):
            raise ValueError(
                "is_active باید مقدار true یا false باشد."
            )

        slot_key = (
            weekday,
            start_time,
            end_time,
        )

        if slot_key in used_slots:
            raise ValueError(
                "برنامه تکراری برای یک روز و بازه زمانی ارسال شده است."
            )

        used_slots.add(slot_key)

        validated_schedules.append(
            {
                "weekday": weekday,
                "start_time": start_time,
                "end_time": end_time,
                "is_active": is_active,
            }
        )

    with transaction.atomic():
        with connection.cursor() as cursor:

            # Lock the habit and verify ownership.
            cursor.execute(
                """
                SELECT status
                FROM public.habits
                WHERE id = %s
                  AND user_id = %s
                FOR UPDATE
                """,
                [habit_id, user_id],
            )

            habit_row = cursor.fetchone()

            if habit_row is None:
                return None

            habit_status = habit_row[0]

            if habit_status not in ("active", "paused"):
                raise ValueError(
                    "فقط برای عادت فعال یا متوقف‌شده "
                    "می‌توان برنامه تنظیم کرد."
                )

            # Replace all previous schedule entries.
            cursor.execute(
                """
                DELETE FROM public.habit_schedules
                WHERE habit_id = %s
                """,
                [habit_id],
            )

            for schedule in validated_schedules:
                cursor.execute(
                    """
                    INSERT INTO public.habit_schedules (
                        habit_id,
                        weekday,
                        start_time,
                        end_time,
                        is_active
                    )
                    VALUES (%s, %s, %s, %s, %s)
                    """,
                    [
                        habit_id,
                        schedule["weekday"],
                        schedule["start_time"],
                        schedule["end_time"],
                        schedule["is_active"],
                    ],
                )

            return _get_schedule_data(
                cursor,
                habit_id,
            )

def get_habit_reminders(user_id, habit_id):
    """
    Return reminders belonging to a habit owned by the user.
    """

    user_id = _parse_uuid(user_id, "user_id")
    habit_id = _parse_uuid(habit_id, "habit_id")

    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT id
            FROM public.habits
            WHERE id = %s
              AND user_id = %s
            """,
            [habit_id, user_id],
        )

        if cursor.fetchone() is None:
            return None

        cursor.execute(
            """
            SELECT
                id,
                remind_at,
                is_active,
                channel,
                created_at
            FROM public.habit_reminders
            WHERE habit_id = %s
            ORDER BY remind_at, created_at
            """,
            [habit_id],
        )

        rows = cursor.fetchall()

    return {
        "habit_id": habit_id,
        "reminders": [
            {
                "id": str(row[0]),
                "remind_at": _format_schedule_time(row[1]),
                "is_active": row[2],
                "channel": row[3],
                "created_at": row[4].isoformat(),
            }
            for row in rows
        ],
    }


@transaction.atomic
def create_habit_reminder(user_id, habit_id, data):
    """
    Create a reminder for a habit owned by the authenticated user.
    """

    user_id = _parse_uuid(user_id, "user_id")
    habit_id = _parse_uuid(habit_id, "habit_id")

    if not isinstance(data, dict):
        raise ValueError("اطلاعات یادآور معتبر نیست.")

    allowed_fields = {
        "remind_at",
        "channel",
        "is_active",
    }

    if set(data.keys()) - allowed_fields:
        raise ValueError("فیلدهای ارسالی یادآور معتبر نیستند.")

    remind_at = _parse_schedule_time(
        data.get("remind_at"),
        "remind_at",
    )

    channel = data.get("channel")

    if (
        not isinstance(channel, str)
        or channel not in ALLOWED_REMINDER_CHANNELS
    ):
        raise ValueError(
            "کانال یادآوری باید push یا email باشد."
        )

    is_active = data.get("is_active", True)

    if not isinstance(is_active, bool):
        raise ValueError(
            "is_active باید مقدار true یا false باشد."
        )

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
            return None

        cursor.execute(
            """
            INSERT INTO public.habit_reminders (
                habit_id,
                remind_at,
                is_active,
                channel
            )
            VALUES (%s, %s, %s, %s)
            RETURNING
                id,
                remind_at,
                is_active,
                channel,
                created_at
            """,
            [
                habit_id,
                remind_at,
                is_active,
                channel,
            ],
        )

        row = cursor.fetchone()

    return {
        "id": str(row[0]),
        "habit_id": habit_id,
        "remind_at": _format_schedule_time(row[1]),
        "is_active": row[2],
        "channel": row[3],
        "created_at": row[4].isoformat(),
    }


@transaction.atomic
def update_habit_reminder(
    user_id,
    habit_id,
    reminder_id,
    data,
):
    """
    Update a reminder belonging to the user's habit.
    """

    user_id = _parse_uuid(user_id, "user_id")
    habit_id = _parse_uuid(habit_id, "habit_id")
    reminder_id = _parse_uuid(reminder_id, "reminder_id")

    if not isinstance(data, dict) or not data:
        raise ValueError(
            "حداقل یک فیلد برای ویرایش ارسال کن."
        )

    allowed_fields = {
        "remind_at",
        "channel",
        "is_active",
    }

    if set(data.keys()) - allowed_fields:
        raise ValueError("فیلدهای ارسالی معتبر نیستند.")

    updates = {}

    if "remind_at" in data:
        updates["remind_at"] = _parse_schedule_time(
            data["remind_at"],
            "remind_at",
        )

    if "channel" in data:
        channel = data["channel"]

        if (
            not isinstance(channel, str)
            or channel not in ALLOWED_REMINDER_CHANNELS
        ):
            raise ValueError(
                "کانال یادآوری باید push یا email باشد."
            )

        updates["channel"] = channel

    if "is_active" in data:
        is_active = data["is_active"]

        if not isinstance(is_active, bool):
            raise ValueError(
                "is_active باید مقدار true یا false باشد."
            )

        updates["is_active"] = is_active

    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT hr.id
            FROM public.habit_reminders AS hr
            INNER JOIN public.habits AS h
                ON h.id = hr.habit_id
            WHERE hr.id = %s
              AND hr.habit_id = %s
              AND h.user_id = %s
            FOR UPDATE OF hr
            """,
            [reminder_id, habit_id, user_id],
        )

        if cursor.fetchone() is None:
            return None

        set_clause = ", ".join(
            f"{field} = %s"
            for field in updates
        )

        cursor.execute(
            f"""
            UPDATE public.habit_reminders
            SET {set_clause}
            WHERE id = %s
              AND habit_id = %s
            RETURNING
                id,
                remind_at,
                is_active,
                channel,
                created_at
            """,
            list(updates.values()) + [
                reminder_id,
                habit_id,
            ],
        )

        row = cursor.fetchone()

    return {
        "id": str(row[0]),
        "habit_id": habit_id,
        "remind_at": _format_schedule_time(row[1]),
        "is_active": row[2],
        "channel": row[3],
        "created_at": row[4].isoformat(),
    }


@transaction.atomic
def delete_habit_reminder(
    user_id,
    habit_id,
    reminder_id,
):
    """
    Delete a reminder only if it belongs to the user's habit.
    """

    user_id = _parse_uuid(user_id, "user_id")
    habit_id = _parse_uuid(habit_id, "habit_id")
    reminder_id = _parse_uuid(reminder_id, "reminder_id")

    with connection.cursor() as cursor:
        cursor.execute(
            """
            DELETE FROM public.habit_reminders AS hr
            USING public.habits AS h
            WHERE hr.id = %s
              AND hr.habit_id = %s
              AND h.id = hr.habit_id
              AND h.user_id = %s
            RETURNING hr.id
            """,
            [reminder_id, habit_id, user_id],
        )

        return cursor.fetchone() is not None

ALLOWED_ACTIVITY_RECORD_STATUSES = {
    "in_progress",
    "completed",
    "cancelled",
}

def _parse_page_number(value, field_name, maximum=None):
    try:
        number = int(value)
    except (ValueError, TypeError):
        raise ValueError(
            f"{field_name} باید عدد صحیح باشد."
        )

    if number < 1:
        raise ValueError(
            f"{field_name} باید بزرگ‌تر از صفر باشد."
        )

    if maximum is not None and number > maximum:
        raise ValueError(
            f"{field_name} نمی‌تواند بیشتر از {maximum} باشد."
        )

    return number


def get_habit_activity_history(
    user_id,
    habit_id,
    page=1,
    page_size=10,
    date_from=None,
    date_to=None,
    activity_status=None,
):
    """
    Retrieve paginated activity history for a habit owned by the user.

    Optional filters:
    - date_from / date_to
    - activity_status
    """

    user_id = _parse_uuid(user_id, "user_id")
    habit_id = _parse_uuid(habit_id, "habit_id")

    page = _parse_page_number(page, "page")
    page_size = _parse_page_number(
        page_size,
        "page_size",
        maximum=100,
    )

    date_from = _parse_date(date_from, "date_from")
    date_to = _parse_date(date_to, "date_to")

    if date_from and date_to and date_from > date_to:
        raise ValueError(
            "date_from نمی‌تواند بعد از date_to باشد."
        )

    if activity_status is not None:
        if activity_status not in ALLOWED_ACTIVITY_RECORD_STATUSES:
            raise ValueError("وضعیت فعالیت معتبر نیست.")

    # Verify habit ownership.
    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT id
            FROM public.habits
            WHERE id = %s
              AND user_id = %s
            """,
            [habit_id, user_id],
        )

        if cursor.fetchone() is None:
            return None

    # Build filters using parameterized SQL.
    conditions = [
        "ar.habit_id = %s",
        "ar.user_id = %s",
    ]

    params = [habit_id, user_id]

    if date_from is not None:
        conditions.append("ar.local_date >= %s")
        params.append(date_from)

    if date_to is not None:
        conditions.append("ar.local_date <= %s")
        params.append(date_to)

    if activity_status is not None:
        conditions.append("ar.status = %s")
        params.append(activity_status)

    where_clause = " AND ".join(conditions)

    # Count matching records.
    with connection.cursor() as cursor:
        cursor.execute(
            f"""
            SELECT COUNT(*)
            FROM public.activity_records AS ar
            WHERE {where_clause}
            """,
            params,
        )

        total_count = cursor.fetchone()[0]

    offset = (page - 1) * page_size

    # Retrieve one page of activity records.
    with connection.cursor() as cursor:
        cursor.execute(
            f"""
            SELECT
                ar.id,
                ar.title,
                ar.start_at,
                ar.end_at,
                ar.duration_seconds,
                ar.quantity,
                ar.unit,
                ar.outcome,
                ar.source,
                ar.status,
                ar.note,
                ar.local_date,
                ar.created_at,

                ar.activity_type_id,
                at.name AS activity_type_name,
                at.tracking_mode,
                at.default_unit

            FROM public.activity_records AS ar

            INNER JOIN public.activity_types AS at
                ON at.id = ar.activity_type_id

            WHERE {where_clause}

            ORDER BY
                ar.local_date DESC,
                ar.created_at DESC,
                ar.id DESC

            LIMIT %s OFFSET %s
            """,
            params + [page_size, offset],
        )

        rows = cursor.fetchall()

    activities = []

    for row in rows:
        activities.append(
    {
        "id": str(row[0]),
        "title": row[1],

        "start_at": (
            row[2].isoformat()
            if row[2]
            else None
        ),

        "end_at": (
            row[3].isoformat()
            if row[3]
            else None
        ),

        "duration_seconds": (
            int(row[4])
            if row[4] is not None
            else None
        ),

        "quantity": (
            float(row[5])
            if row[5] is not None
            else None
        ),

        "unit": row[6],
        "outcome": row[7],
        "source": row[8],
        "status": row[9],
        "note": row[10],
        "local_date": row[11].isoformat(),
        "created_at": row[12].isoformat(),

        "activity_type": {
            "id": str(row[13]),
            "name": row[14],
            "tracking_mode": row[15],
            "default_unit": row[16],
        },
    }
)

    total_pages = (
        (total_count + page_size - 1) // page_size
    )

    return {
        "habit_id": habit_id,

        "pagination": {
            "count": total_count,
            "page": page,
            "page_size": page_size,
            "total_pages": total_pages,
            "next_page": (
                page + 1
                if page < total_pages
                else None
            ),
            "previous_page": (
                page - 1
                if page > 1
                else None
            ),
        },

        "filters": {
            "date_from": (
                date_from.isoformat()
                if date_from
                else None
            ),
            "date_to": (
                date_to.isoformat()
                if date_to
                else None
            ),
            "status": activity_status,
        },

        "activities": activities,
    }

def get_weekly_habit_matrix(user_id, week_of=None):
    """
    Return a weekly completion matrix for all active habits
    belonging to the authenticated user.

    Database weekday convention:
    0 = Saturday, ..., 6 = Friday.

    If a habit has no schedule rows, it is considered
    scheduled every day by default.
    """

    user_id = _parse_uuid(user_id, "user_id")

    today = _get_user_today(user_id)

    selected_date = _parse_date(
        week_of,
        "week_of",
    ) or today

    # Find Saturday of the selected week.
    days_since_saturday = (
        selected_date.weekday() - 5
    ) % 7

    week_start = selected_date - timedelta(
        days=days_since_saturday
    )

    week_end = week_start + timedelta(days=6)

    weekday_names = [
        "شنبه",
        "یکشنبه",
        "دوشنبه",
        "سه‌شنبه",
        "چهارشنبه",
        "پنجشنبه",
        "جمعه",
    ]

    week_days = []

    for offset in range(7):
        current_date = week_start + timedelta(
            days=offset
        )

        week_days.append(
            {
                "date": current_date.isoformat(),
                "weekday": offset,
                "weekday_name": weekday_names[offset],
                "is_today": current_date == today,
                "is_future": current_date > today,
            }
        )

    # Retrieve active habits that overlap the selected week.
    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT
                h.id,
                h.title,
                h.status,
                h.start_date,
                h.end_date,
                h.goal_direction,

                at.name AS activity_type_name,
                at.tracking_mode,
                at.default_unit

            FROM public.habits AS h

            INNER JOIN public.activity_types AS at
                ON at.id = h.activity_type_id

            WHERE h.user_id = %s
              AND h.status = 'active'
              AND h.start_date <= %s
              AND (
                    h.end_date IS NULL
                    OR h.end_date >= %s
              )

            ORDER BY h.created_at DESC
            """,
            [
                user_id,
                week_end,
                week_start,
            ],
        )

        habit_rows = cursor.fetchall()

    # No habits: return an empty matrix.
    if not habit_rows:
        return {
            "week": {
                "start_date": week_start.isoformat(),
                "end_date": week_end.isoformat(),
                "today": today.isoformat(),
                "days": week_days,
            },
            "summary": {
                "active_habits_count": 0,
                "scheduled_days": 0,
                "evaluated_days": 0,
                "completed_days": 0,
                "missed_days": 0,
                "completion_rate": 0,
            },
            "habits": [],
        }

    habits = {}

    for row in habit_rows:
        habit_id = str(row[0])

        habits[habit_id] = {
            "id": habit_id,
            "title": row[1],
            "status": row[2],
            "start_date": row[3],
            "end_date": row[4],
            "goal_direction": row[5],
            "activity_type_name": row[6],
            "tracking_mode": row[7],
            "default_unit": row[8],
            "days": [],
        }

    habit_ids = list(habits.keys())

    placeholders = ", ".join(
        ["%s"] * len(habit_ids)
    )

    # Retrieve configured weekly schedules.
    schedules = {
        habit_id: {
            "configured": False,
            "days": {
                weekday: []
                for weekday in range(7)
            },
        }
        for habit_id in habit_ids
    }

    with connection.cursor() as cursor:
        cursor.execute(
            f"""
            SELECT
                habit_id,
                weekday,
                start_time,
                end_time,
                is_active
            FROM public.habit_schedules
            WHERE habit_id IN ({placeholders})
            ORDER BY weekday, start_time
            """,
            habit_ids,
        )

        schedule_rows = cursor.fetchall()

    for row in schedule_rows:
        habit_id = str(row[0])
        weekday = row[1]

        schedules[habit_id]["configured"] = True

        if row[4]:
            schedules[habit_id]["days"][weekday].append(
                {
                    "start_time": _format_schedule_time(row[2]),
                    "end_time": _format_schedule_time(row[3]),
                }
            )

    # Retrieve daily goal versions valid during this week.
    daily_goals = {
        habit_id: []
        for habit_id in habit_ids
    }

    with connection.cursor() as cursor:
        cursor.execute(
            f"""
            SELECT
                habit_id,
                target_value,
                unit,
                valid_from,
                valid_to
            FROM public.habit_goals
            WHERE habit_id IN ({placeholders})
              AND period_type = 'daily'
              AND valid_from <= %s
              AND (
                    valid_to IS NULL
                    OR valid_to >= %s
              )
            ORDER BY valid_from
            """,
            habit_ids + [week_end, week_start],
        )

        goal_rows = cursor.fetchall()

    for row in goal_rows:
        habit_id = str(row[0])

        daily_goals[habit_id].append(
            {
                "target_value": float(row[1]),
                "unit": row[2],
                "valid_from": row[3],
                "valid_to": row[4],
            }
        )

    # Aggregate completed and in-progress activities by date.
    activities_by_day = {}

    with connection.cursor() as cursor:
        cursor.execute(
            f"""
            SELECT
                habit_id,
                local_date,

                COUNT(*) FILTER (
                    WHERE status = 'completed'
                          AND verification_status = 'approved'
                ) AS completed_count,

                COUNT(*) FILTER (
                    WHERE status = 'in_progress'
                ) AS in_progress_count,

                COALESCE(
                    SUM(duration_seconds) FILTER (
                        WHERE status = 'completed'
                          AND verification_status = 'approved'
                    ),
                    0
                ) AS duration_seconds,

                COALESCE(
                    SUM(quantity) FILTER (
                        WHERE status = 'completed'
                          AND verification_status = 'approved'
                    ),
                    0
                ) AS quantity,

                MAX(unit) FILTER (
                    WHERE status = 'completed'
                          AND verification_status = 'approved'
                ) AS unit

            FROM public.activity_records

            WHERE user_id = %s
              AND habit_id IN ({placeholders})
              AND local_date BETWEEN %s AND %s

            GROUP BY habit_id, local_date

            ORDER BY local_date
            """,
            [
                user_id,
                *habit_ids,
                week_start,
                week_end,
            ],
        )

        activity_rows = cursor.fetchall()

    for row in activity_rows:
        key = (
            str(row[0]),
            row[1],
        )

        activities_by_day[key] = {
            "completed_count": int(row[2]),
            "in_progress_count": int(row[3]),
            "duration_seconds": int(row[4]),
            "quantity": float(row[5]),
            "unit": row[6],
        }

    # Conversion factors for duration-based activities.
    duration_unit_factors = {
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

    completed_days = 0
    missed_days = 0
    evaluated_days = 0
    scheduled_days_count = 0

    # Build the matrix: one row per habit, seven cells per row.
    for habit_id, habit in habits.items():

        schedule = schedules[habit_id]

        habit_summary = {
            "scheduled_days": 0,
            "completed_days": 0,
            "missed_days": 0,
        }

        for day_info in week_days:

            current_date = date.fromisoformat(
                day_info["date"]
            )

            weekday = day_info["weekday"]

            is_active_on_date = (
                habit["start_date"] <= current_date
                and (
                    habit["end_date"] is None
                    or habit["end_date"] >= current_date
                )
            )

            if schedule["configured"]:
                day_schedule = schedule["days"][weekday]
                is_scheduled = bool(day_schedule)
            else:
                # No schedule configured: every day is expected.
                day_schedule = []
                is_scheduled = True

            activity = activities_by_day.get(
                (habit_id, current_date),
                {
                    "completed_count": 0,
                    "in_progress_count": 0,
                    "duration_seconds": 0,
                    "quantity": 0,
                    "unit": None,
                },
            )

            completed_count = activity["completed_count"]
            in_progress_count = activity["in_progress_count"]

            # Find the daily goal version valid on this date.
            goal = next(
                (
                    item
                    for item in daily_goals[habit_id]
                    if item["valid_from"] <= current_date
                    and (
                        item["valid_to"] is None
                        or item["valid_to"] >= current_date
                    )
                ),
                None,
            )

            target_value = (
                goal["target_value"]
                if goal
                else None
            )

            goal_unit = (
                goal["unit"]
                if goal
                else habit["default_unit"]
            )

            tracking_mode = habit["tracking_mode"]

            # Calculate current value based on tracking mode.
            if tracking_mode == "duration":
                normalized_unit = (
                    (goal_unit or "").strip().lower()
                )

                factor = duration_unit_factors.get(
                    normalized_unit
                )

                if factor:
                    current_value = (
                        activity["duration_seconds"] / factor
                    )
                    current_value_unit = goal_unit
                else:
                    current_value = activity["duration_seconds"]
                    current_value_unit = "seconds"

            elif tracking_mode in ("count", "quantity"):
                current_value = activity["quantity"]
                current_value_unit = (
                    activity["unit"]
                    or goal_unit
                )

            elif tracking_mode == "boolean":
                current_value = completed_count
                current_value_unit = None

            else:
                current_value = 0
                current_value_unit = None

            current_value = round(
                float(current_value),
                2,
            )

            # Determine daily goal progress.
                        # Determine daily goal progress.
            progress_percent = None
            is_target_reached = None

            goal_direction = habit["goal_direction"]

            has_activity = (
                completed_count > 0
                or in_progress_count > 0
            )

            units_match = (
                current_value_unit == goal_unit
            )

            if goal and is_scheduled:

                # Increase / Maintain:
                # The recorded value must reach or exceed the target.
                if (
                    goal_direction in ("increase", "maintain")
                    and target_value > 0
                    and units_match
                ):
                    progress_percent = round(
                        min(
                            (current_value / target_value) * 100,
                            100,
                        ),
                        2,
                    )

                    is_target_reached = (
                        current_value >= target_value
                    )

                # Decrease:
                # The recorded value must stay at or below the target.
                elif (
                    goal_direction == "decrease"
                    and target_value > 0
                    and units_match
                ):
                    # On the current day, do not evaluate an empty
                    # record set as success before the day is over.
                    if current_date < today or has_activity:

                        is_target_reached = (
                            current_value <= target_value
                        )

                        if is_target_reached:
                            progress_percent = 100.0

                        elif current_value > 0:
                            progress_percent = round(
                                (
                                    target_value
                                    / current_value
                                ) * 100,
                                2,
                            )

                # Avoid:
                # Any recorded activity means the avoidance goal
                # was broken. A day without activity is successful
                # only after that day has ended.
                elif goal_direction == "avoid":

                    if has_activity:
                        is_target_reached = False

                    elif current_date < today:
                        is_target_reached = True

            # Determine cell status.
            if not is_active_on_date:
                cell_status = "not_active"

            elif current_date > today:
                cell_status = (
                    "not_scheduled"
                    if not is_scheduled
                    else "upcoming"
                )

            elif (
                goal
                and goal_direction == "avoid"
                and has_activity
            ):
                cell_status = "missed"

            elif (
                goal
                and goal_direction == "decrease"
                and is_target_reached is False
            ):
                cell_status = "missed"

            elif is_target_reached is True:
                cell_status = "completed"

            elif has_activity:
                cell_status = "in_progress"

            elif not is_scheduled:
                cell_status = "not_scheduled"

            elif current_date == today:
                cell_status = "pending"

            else:
                cell_status = "missed"

            # An activity may be logged on a non-scheduled day.
            activity_outside_schedule = (
                not is_scheduled
                and (
                    completed_count > 0
                    or in_progress_count > 0
                )
            )

            cell = {
                "date": current_date.isoformat(),
                "weekday": weekday,
                "weekday_name": weekday_names[weekday],

                "scheduled": is_scheduled,
                "schedule": day_schedule,

                "status": cell_status,

                "current_value": current_value,
                "current_value_unit": current_value_unit,

                "target_value": target_value,
                "unit": goal_unit,

                "progress_percent": progress_percent,
                "is_target_reached": is_target_reached,

                "completed_activity_count": completed_count,
                "in_progress_activity_count": in_progress_count,

                "activity_outside_schedule": (
                    activity_outside_schedule
                ),

                "is_today": current_date == today,
            }

            habit["days"].append(cell)

            # Summary includes scheduled days up to today.
            if is_active_on_date and is_scheduled:
                habit_summary["scheduled_days"] += 1

                if current_date <= today:
                    evaluated_days += 1

                    if cell_status == "completed":
                        habit_summary["completed_days"] += 1
                        completed_days += 1

                    elif cell_status == "missed":
                        habit_summary["missed_days"] += 1
                        missed_days += 1

        scheduled_days_count += (
            habit_summary["scheduled_days"]
        )

        habit["summary"] = habit_summary

    completion_rate = (
        round(
            (completed_days / evaluated_days) * 100,
            2,
        )
        if evaluated_days > 0
        else 0
    )

    # Remove internal date objects from the response.
    response_habits = []

    for habit in habits.values():
        habit["start_date"] = habit["start_date"].isoformat()
        habit["end_date"] = (
            habit["end_date"].isoformat()
            if habit["end_date"]
            else None
        )

        response_habits.append(habit)

    return {
        "week": {
            "start_date": week_start.isoformat(),
            "end_date": week_end.isoformat(),
            "today": today.isoformat(),
            "days": week_days,
        },

        "summary": {
            "active_habits_count": len(response_habits),
            "scheduled_days": scheduled_days_count,
            "evaluated_days": evaluated_days,
            "completed_days": completed_days,
            "missed_days": missed_days,
            "completion_rate": completion_rate,
        },

        "habits": response_habits,
    }

def get_monthly_habit_heatmap(user_id, month=None):
    """
    Build a monthly habit consistency heatmap.

    Month format: YYYY-MM (Gregorian database month).

    Completion rules:
    - increase / maintain: current value >= daily target
    - decrease: current value <= daily target
    - avoid: no recorded activity for numeric tracking
    - boolean: an explicitly completed record means success

    Future dates are not evaluated.
    Activities are counted based on status='completed',
    """

    user_id = _parse_uuid(user_id, "user_id")
    today = _get_user_today(user_id)

    # Validate selected month.
    if month is None:
        month_start = today.replace(day=1)
    else:
        if (
            not isinstance(month, str)
            or len(month) != 7
            or month[4] != "-"
        ):
            raise ValueError(
                "فرمت ماه باید YYYY-MM باشد."
            )

        try:
            year = int(month[:4])
            month_number = int(month[5:7])

            month_start = date(
                year,
                month_number,
                1,
            )
        except (ValueError, TypeError):
            raise ValueError(
                "ماه انتخاب‌شده معتبر نیست."
            )

    # Calculate the final day of the selected month.
    if month_start.month == 12:
        next_month = date(
            month_start.year + 1,
            1,
            1,
        )
    else:
        next_month = date(
            month_start.year,
            month_start.month + 1,
            1,
        )

    month_end = next_month - timedelta(days=1)

    weekday_names = [
        "شنبه",
        "یکشنبه",
        "دوشنبه",
        "سه‌شنبه",
        "چهارشنبه",
        "پنجشنبه",
        "جمعه",
    ]

    # Retrieve active habits overlapping the selected month.
    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT
                h.id,
                h.title,
                h.start_date,
                h.end_date,
                h.goal_direction,
                at.tracking_mode,
                at.default_unit

            FROM public.habits AS h

            INNER JOIN public.activity_types AS at
                ON at.id = h.activity_type_id

            WHERE h.user_id = %s
              AND h.status = 'active'
              AND h.start_date <= %s
              AND (
                    h.end_date IS NULL
                    OR h.end_date >= %s
              )

            ORDER BY h.created_at DESC
            """,
            [
                user_id,
                month_end,
                month_start,
            ],
        )

        habit_rows = cursor.fetchall()

    habit_ids = [
        str(row[0])
        for row in habit_rows
    ]

    # Retrieve schedules for all active habits.
    schedules = {
        habit_id: {
            "configured": False,
            "weekdays": set(),
        }
        for habit_id in habit_ids
    }

    if habit_ids:
        placeholders = ", ".join(
            ["%s"] * len(habit_ids)
        )

        with connection.cursor() as cursor:
            cursor.execute(
                f"""
                SELECT
                    habit_id,
                    weekday,
                    is_active
                FROM public.habit_schedules
                WHERE habit_id IN ({placeholders})
                """,
                habit_ids,
            )

            schedule_rows = cursor.fetchall()

        for row in schedule_rows:
            habit_id = str(row[0])

            schedules[habit_id]["configured"] = True

            if row[2]:
                schedules[habit_id]["weekdays"].add(
                    row[1]
                )

    # Retrieve daily goal versions.
    daily_goals = {
        habit_id: []
        for habit_id in habit_ids
    }

    if habit_ids:
        with connection.cursor() as cursor:
            cursor.execute(
                f"""
                SELECT
                    habit_id,
                    target_value,
                    unit,
                    valid_from,
                    valid_to

                FROM public.habit_goals

                WHERE habit_id IN ({placeholders})
                  AND period_type = 'daily'
                  AND valid_from <= %s
                  AND (
                        valid_to IS NULL
                        OR valid_to >= %s
                  )

                ORDER BY valid_from
                """,
                habit_ids + [
                    month_end,
                    month_start,
                ],
            )

            goal_rows = cursor.fetchall()

        for row in goal_rows:
            habit_id = str(row[0])

            daily_goals[habit_id].append(
                {
                    "target_value": float(row[1]),
                    "unit": row[2],
                    "valid_from": row[3],
                    "valid_to": row[4],
                }
            )

    # Aggregate activity records by habit and local date.
    activities = {}

    if habit_ids:
        with connection.cursor() as cursor:
            cursor.execute(
                f"""
                SELECT
                    habit_id,
                    local_date,

                    COUNT(*) FILTER (
                        WHERE status = 'completed'
                          AND verification_status = 'approved'
                    ) AS completed_count,

                    COUNT(*) FILTER (
                        WHERE status = 'in_progress'
                    ) AS in_progress_count,

                    COALESCE(
                        SUM(duration_seconds) FILTER (
                            WHERE status = 'completed'
                          AND verification_status = 'approved'
                        ),
                        0
                    ) AS duration_seconds,

                    COALESCE(
                        SUM(quantity) FILTER (
                            WHERE status = 'completed'
                          AND verification_status = 'approved'
                        ),
                        0
                    ) AS quantity,

                    MAX(unit) FILTER (
                        WHERE status = 'completed'
                          AND verification_status = 'approved'
                    ) AS unit

                FROM public.activity_records

                WHERE user_id = %s
                  AND habit_id IN ({placeholders})
                  AND local_date BETWEEN %s AND %s

                GROUP BY habit_id, local_date
                """,
                [
                    user_id,
                    *habit_ids,
                    month_start,
                    month_end,
                ],
            )

            activity_rows = cursor.fetchall()

        for row in activity_rows:
            activities[
                (str(row[0]), row[1])
            ] = {
                "completed_count": int(row[2]),
                "in_progress_count": int(row[3]),
                "duration_seconds": int(row[4]),
                "quantity": float(row[5]),
                "unit": row[6],
            }

    duration_unit_factors = {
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

    calendar_days = []

    evaluated_daily_rates = []

    perfect_days_count = 0
    zero_completion_days_count = 0

    total_scheduled_habit_days = 0
    total_evaluated_habit_days = 0
    total_completed_habit_days = 0

    current_date = month_start

    while current_date <= month_end:

        # Saturday = 0 ... Friday = 6
        weekday = (
            current_date.weekday() - 5
        ) % 7

        eligible_habits = []
        completed_habits = 0

        for row in habit_rows:

            habit_id = str(row[0])

            (
                _,
                title,
                start_date,
                end_date,
                goal_direction,
                tracking_mode,
                default_unit,
            ) = row

            # Check whether the habit is active on this date.
            if current_date < start_date:
                continue

            if end_date and current_date > end_date:
                continue

            schedule = schedules[habit_id]

            # No configured schedule means every day is scheduled.
            if schedule["configured"]:
                is_scheduled = (
                    weekday in schedule["weekdays"]
                )
            else:
                is_scheduled = True

            if not is_scheduled:
                continue

            total_scheduled_habit_days += 1

            # Future dates are visible but never evaluated.
            if current_date > today:
                continue

            goal = next(
                (
                    item
                    for item in daily_goals[habit_id]
                    if item["valid_from"] <= current_date
                    and (
                        item["valid_to"] is None
                        or item["valid_to"] >= current_date
                    )
                ),
                None,
            )

            activity = activities.get(
                (habit_id, current_date),
                {
                    "completed_count": 0,
                    "in_progress_count": 0,
                    "duration_seconds": 0,
                    "quantity": 0,
                    "unit": None,
                },
            )

            completed_count = activity["completed_count"]
            in_progress_count = activity["in_progress_count"]

            current_value = 0.0
            current_unit = None

            if tracking_mode == "boolean":
                # A completed boolean record explicitly confirms
                # that the habit was performed.
                target = (
                    goal["target_value"]
                    if goal
                    else 1
                )

                target_reached = (
                    completed_count >= target
                )

                eligible_habits.append(habit_id)

                if target_reached:
                    completed_habits += 1

                continue

            # Numeric modes require a valid daily goal.
            if goal is None:
                continue

            target = goal["target_value"]
            goal_unit = goal["unit"]

            if tracking_mode == "duration":
                normalized_unit = (
                    (goal_unit or "").strip().lower()
                )

                factor = duration_unit_factors.get(
                    normalized_unit
                )

                if factor is None:
                    continue

                current_value = (
                    activity["duration_seconds"] / factor
                )

                current_unit = goal_unit

            elif tracking_mode in ("count", "quantity"):
                current_value = activity["quantity"]

                current_unit = (
                    activity["unit"]
                    or goal_unit
                    or default_unit
                )

            else:
                continue

            if current_unit != goal_unit:
                continue

            eligible_habits.append(habit_id)

            # Evaluate based on the goal direction.
            if goal_direction in ("increase", "maintain"):
                is_completed = current_value >= target

            elif goal_direction == "decrease":
                is_completed = current_value <= target

            elif goal_direction == "avoid":
                is_completed = (
                    completed_count == 0
                    and in_progress_count == 0
                )

            else:
                continue

            if is_completed:
                completed_habits += 1

        scheduled_count = sum(
            1
            for row in habit_rows
            if (
                row[2] <= current_date
                and (
                    row[3] is None
                    or row[3] >= current_date
                )
                and (
                    not schedules[str(row[0])]["configured"]
                    or weekday in schedules[
                        str(row[0])
                    ]["weekdays"]
                )
            )
        )

        evaluated_count = len(eligible_habits)

        if current_date > today:
            completion_rate = None
            intensity = (
                "upcoming"
                if scheduled_count > 0
                else "not_applicable"
            )

        elif evaluated_count > 0:
            completion_rate = round(
                (
                    completed_habits
                    / evaluated_count
                ) * 100,
                2,
            )

            if completion_rate >= 100:
                intensity = "full"
                perfect_days_count += 1

            elif completion_rate >= 75:
                intensity = "high"

            elif completion_rate >= 50:
                intensity = "medium"

            elif completion_rate > 0:
                intensity = "low"

            else:
                intensity = "none"
                zero_completion_days_count += 1

            evaluated_daily_rates.append(
                completion_rate
            )

            total_evaluated_habit_days += evaluated_count
            total_completed_habit_days += completed_habits

        else:
            completion_rate = None
            intensity = "not_applicable"

        calendar_days.append(
            {
                "date": current_date.isoformat(),
                "day": current_date.day,
                "weekday": weekday,
                "weekday_name": weekday_names[weekday],

                "is_today": current_date == today,
                "is_future": current_date > today,

                "scheduled_habits_count": scheduled_count,
                "evaluated_habits_count": evaluated_count,
                "completed_habits_count": completed_habits,

                "completion_rate": completion_rate,
                "intensity": intensity,
            }
        )

        current_date += timedelta(days=1)

    average_completion_rate = (
        round(
            sum(evaluated_daily_rates)
            / len(evaluated_daily_rates),
            2,
        )
        if evaluated_daily_rates
        else None
    )

    return {
        "month": {
            "value": month_start.strftime("%Y-%m"),
            "start_date": month_start.isoformat(),
            "end_date": month_end.isoformat(),
            "today": today.isoformat(),
            "days_count": len(calendar_days),
        },

        "summary": {
            "active_habits_count": len(habit_rows),

            "average_completion_rate": (
                average_completion_rate
            ),

            "evaluated_days_count": len(
                evaluated_daily_rates
            ),

            "perfect_days_count": perfect_days_count,

            "zero_completion_days_count": (
                zero_completion_days_count
            ),

            "scheduled_habit_days": (
                total_scheduled_habit_days
            ),

            "evaluated_habit_days": (
                total_evaluated_habit_days
            ),

            "completed_habit_days": (
                total_completed_habit_days
            ),
        },

        "days": calendar_days,
    }