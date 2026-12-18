from uuid import UUID

from django.db import connection


XP_LEVEL_BASE = 100


def _parse_uuid(value, field_name="user_id"):
    try:
        return str(UUID(str(value)))
    except (ValueError, TypeError, AttributeError):
        raise ValueError(
            f"{field_name} باید یک UUID معتبر باشد."
        )


def calculate_level_progress(total_xp):
    """
    Calculate the user's level based on total awarded XP.

    Level 1 -> 100 XP to reach level 2
    Level 2 -> 200 XP to reach level 3
    Level 3 -> 300 XP to reach level 4

    The XP requirement increases by 100 for each level.
    """

    try:
        total_xp = int(total_xp)
    except (ValueError, TypeError):
        total_xp = 0

    remaining_xp = max(total_xp, 0)

    level = 1
    xp_required = XP_LEVEL_BASE

    while remaining_xp >= xp_required:
        remaining_xp -= xp_required
        level += 1
        xp_required = XP_LEVEL_BASE * level

    progress_percent = round(
        (remaining_xp / xp_required) * 100,
        2,
    )

    return {
        "level": level,
        "xp_in_current_level": remaining_xp,
        "xp_required_for_next_level": xp_required,
        "xp_remaining_to_next_level": (
            xp_required - remaining_xp
        ),
        "progress_percent": progress_percent,
    }


def get_gamification_summary(user_id):
    """
    Retrieve the user's XP balance, level and streak summary.
    """

    user_id = _parse_uuid(user_id)

    with connection.cursor() as cursor:

        # 1. Calculate total awarded XP.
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

        # 2. Retrieve cached streak information.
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
        current_streak, longest_streak, last_activity_date = (
            streak_row
        )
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
    """
    Retrieve the latest XP transactions of a user.
    """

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