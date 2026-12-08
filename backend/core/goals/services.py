
from datetime import date
from decimal import Decimal, InvalidOperation
from uuid import UUID

from django.db import connection, transaction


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
