from uuid import UUID

from django.db import connection


def _parse_uuid(value, field_name="user_id"):
    try:
        return str(UUID(str(value)))
    except (ValueError, TypeError, AttributeError):
        raise ValueError(
            f"{field_name} باید یک UUID معتبر باشد."
        )


def _calculate_level_progress_from_levels(total_xp, levels):
    """Calculate level progress from the configured xp_levels rows.

    Each row must be a tuple/list in this order:
        (level_number, name, min_xp, max_xp)

    max_xp is inclusive. The final level is expected to have max_xp=None.
    """

    try:
        total_xp = int(total_xp)
    except (TypeError, ValueError, OverflowError):
        total_xp = 0

    total_xp = max(total_xp, 0)
    normalized_levels = []

    for row in levels:
        if len(row) != 4:
            raise ValueError(
                "ساختار اطلاعات جدول xp_levels معتبر نیست."
            )

        level_number, name, min_xp, max_xp = row

        try:
            level_number = int(level_number)
            min_xp = int(min_xp)
            max_xp = int(max_xp) if max_xp is not None else None
        except (TypeError, ValueError, OverflowError):
            raise ValueError(
                "مقادیر سطح‌بندی در جدول xp_levels معتبر نیستند."
            )

        if min_xp < 0 or (
            max_xp is not None and max_xp < min_xp
        ):
            raise ValueError(
                "بازه XP یکی از سطح‌ها در جدول xp_levels معتبر نیست."
            )

        normalized_levels.append(
            (level_number, str(name), min_xp, max_xp)
        )

    normalized_levels.sort(key=lambda item: item[0])

    if not normalized_levels:
        raise ValueError(
            "هیچ سطحی در جدول xp_levels تعریف نشده است."
        )

    # Validate that level ranges are ordered and contiguous.
    for index, current in enumerate(normalized_levels):
        if index == len(normalized_levels) - 1:
            if current[3] is not None:
                raise ValueError(
                    "حداکثر XP آخرین سطح باید NULL باشد."
                )
            continue

        next_level = normalized_levels[index + 1]
        if current[3] is None or next_level[2] != current[3] + 1:
            raise ValueError(
                "بازه سطح‌ها در جدول xp_levels پیوسته نیست."
            )

    current_index = None

    for index, level in enumerate(normalized_levels):
        _, _, min_xp, max_xp = level

        if total_xp >= min_xp and (
            max_xp is None or total_xp <= max_xp
        ):
            current_index = index
            break

    if current_index is None:
        raise ValueError(
            "مجموع XP کاربر در هیچ‌یک از بازه‌های جدول xp_levels قرار نمی‌گیرد."
        )

    level_number, level_name, min_xp, _ = normalized_levels[current_index]
    xp_in_current_level = total_xp - min_xp

    if current_index + 1 < len(normalized_levels):
        next_level_min_xp = normalized_levels[current_index + 1][2]
        xp_required_for_next_level = next_level_min_xp - min_xp
        xp_remaining_to_next_level = max(
            next_level_min_xp - total_xp,
            0,
        )
        progress_percent = round(
            min(
                (xp_in_current_level / xp_required_for_next_level) * 100,
                100,
            ),
            2,
        )
    else:
        # The last configured level has no upper XP threshold.
        xp_required_for_next_level = None
        xp_remaining_to_next_level = None
        progress_percent = 100.0

    return {
        "level": level_number,
        "name": level_name,
        "xp_in_current_level": xp_in_current_level,
        "xp_required_for_next_level": xp_required_for_next_level,
        "xp_remaining_to_next_level": xp_remaining_to_next_level,
        "progress_percent": progress_percent,
        "is_max_level": current_index == len(normalized_levels) - 1,
    }


def calculate_level_progress(total_xp):
    """Read the level configuration from PostgreSQL and calculate progress."""

    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT
                level_number,
                name,
                min_xp,
                max_xp
            FROM public.xp_levels
            ORDER BY level_number ASC
            """
        )
        levels = cursor.fetchall()

    return _calculate_level_progress_from_levels(
        total_xp,
        levels,
    )


def get_gamification_summary(user_id):
    """Retrieve the user's XP balance, level and streak summary."""

    user_id = _parse_uuid(user_id)

    with connection.cursor() as cursor:
        # Calculate the total awarded XP from the canonical XP ledger.
        cursor.execute(
            """
            SELECT COALESCE(SUM(amount), 0)
            FROM public.xp_transactions
            WHERE user_id = %s
              AND status = 'awarded'
            """,
            [user_id],
        )

        row = cursor.fetchone()
        total_xp = max(int(row[0] or 0), 0)

        # Retrieve cached streak information.
        cursor.execute(
            """
            SELECT
                current_streak,
                longest_streak,
                last_activity_date
            FROM public.user_streaks
            WHERE user_id = %s
            """,
            [user_id],
        )

        streak_row = cursor.fetchone()

    if streak_row:
        current_streak, longest_streak, last_activity_date = streak_row
    else:
        current_streak = 0
        longest_streak = 0
        last_activity_date = None

    level_data = calculate_level_progress(total_xp)

    return {
        "total_xp": total_xp,
        "level": level_data,
        "streak": {
            "current_streak": current_streak,
            "longest_streak": longest_streak,
            "last_activity_date": (
                last_activity_date.isoformat()
                if last_activity_date
                else None
            ),
        },
    }


def get_xp_transactions(user_id, limit=20):
    """Retrieve the latest XP transactions of a user."""

    user_id = _parse_uuid(user_id)

    try:
        limit = int(limit)
    except (ValueError, TypeError):
        raise ValueError(
            "تعداد تراکنش‌ها معتبر نیست."
        )

    if limit < 1 or limit > 50:
        raise ValueError(
            "تعداد تراکنش‌ها باید بین ۱ تا ۵۰ باشد."
        )

    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT
                id,
                transaction_type,
                rule_code,
                amount,
                status,
                source_date,
                description,
                created_at
            FROM public.xp_transactions
            WHERE user_id = %s
            ORDER BY created_at DESC, id DESC
            LIMIT %s
            """,
            [user_id, limit],
        )

        rows = cursor.fetchall()

    transactions = []

    for row in rows:
        (
            transaction_id,
            transaction_type,
            rule_code,
            amount,
            transaction_status,
            source_date,
            description,
            created_at,
        ) = row

        transactions.append(
            {
                "id": str(transaction_id),
                "transaction_type": transaction_type,
                "rule_code": rule_code,
                "amount": amount,
                "status": transaction_status,
                "source_date": (
                    source_date.isoformat()
                    if source_date
                    else None
                ),
                "description": description,
                "created_at": created_at.isoformat(),
            }
        )

    return {
        "count": len(transactions),
        "transactions": transactions,
    }
