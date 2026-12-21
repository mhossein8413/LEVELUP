from datetime import timedelta
from math import ceil
from uuid import UUID
from zoneinfo import ZoneInfo

from django.db import connection
from django.utils import timezone


LEADERBOARD_TIMEZONE = "Asia/Tehran"
MAX_PAGE_SIZE = 50


def _parse_uuid(value, field_name="user_id"):
    try:
        return str(UUID(str(value)))
    except (ValueError, TypeError, AttributeError):
        raise ValueError(f"{field_name} باید یک UUID معتبر باشد.")


def _parse_pagination(page=1, page_size=20):
    try:
        page = int(page)
        page_size = int(page_size)
    except (TypeError, ValueError, OverflowError):
        raise ValueError("شماره صفحه و اندازه صفحه باید عدد صحیح باشند.")

    if page < 1:
        raise ValueError("شماره صفحه باید حداقل ۱ باشد.")
    if page_size < 1 or page_size > MAX_PAGE_SIZE:
        raise ValueError("اندازه صفحه باید بین ۱ تا ۵۰ باشد.")

    return page, page_size, (page - 1) * page_size


def _get_period_dates(period):
    if period not in {"week", "month", "all"}:
        raise ValueError("بازه رتبه‌بندی باید week، month یا all باشد.")

    local_today = timezone.now().astimezone(
        ZoneInfo(LEADERBOARD_TIMEZONE)
    ).date()

    if period == "all":
        return None, local_today

    if period == "month":
        return local_today.replace(day=1), local_today

    # LEVEL UP uses a Saturday-first week for the Persian calendar UI.
    days_since_saturday = (local_today.weekday() - 5) % 7
    week_start = local_today - timedelta(days=days_since_saturday)
    return week_start, local_today


LEADERBOARD_CTE = """
WITH xp_totals AS (
    SELECT
        xt.user_id,
        SUM(xt.amount)::BIGINT AS raw_xp
    FROM public.xp_transactions AS xt
    WHERE xt.status = 'awarded'
      AND (
            %s::DATE IS NULL
            OR COALESCE(
                xt.source_date,
                (xt.created_at AT TIME ZONE %s)::DATE
            ) >= %s::DATE
      )
      AND COALESCE(
            xt.source_date,
            (xt.created_at AT TIME ZONE %s)::DATE
      ) <= %s::DATE
    GROUP BY xt.user_id
), eligible AS (
    SELECT
        u.id AS user_id,
        u.username,
        COALESCE(
            NULLIF(BTRIM(up.display_name), ''),
            NULLIF(BTRIM(CONCAT_WS(' ', u.first_name, u.last_name)), ''),
            u.username
        ) AS display_name,
        up.avatar_url,
        COALESCE(us.current_streak, 0)::INTEGER AS streak_days,
        GREATEST(COALESCE(xt.raw_xp, 0), 0)::BIGINT AS xp
    FROM public.users AS u
    INNER JOIN public.user_preferences AS pref
        ON pref.user_id = u.id
    INNER JOIN public.user_profiles AS up
        ON up.user_id = u.id
    LEFT JOIN public.user_streaks AS us
        ON us.user_id = u.id
    LEFT JOIN xp_totals AS xt
        ON xt.user_id = u.id
    WHERE u.is_active = TRUE
      AND pref.show_on_leaderboard = TRUE
      AND pref.profile_visibility = 'public'
), ranked AS (
    SELECT
        e.*,
        RANK() OVER (ORDER BY e.xp DESC)::INTEGER AS rank,
        ROW_NUMBER() OVER (ORDER BY e.xp DESC, e.user_id ASC)::INTEGER AS row_number
    FROM eligible AS e
)
"""


def _period_params(start_date, end_date):
    return [
        start_date,
        LEADERBOARD_TIMEZONE,
        start_date,
        LEADERBOARD_TIMEZONE,
        end_date,
    ]


def _serialize_leaderboard_row(row, current_user_id):
    (
        user_id,
        username,
        display_name,
        avatar_url,
        streak_days,
        xp,
        rank,
    ) = row

    return {
        "id": str(user_id),
        "username": username,
        "display_name": display_name,
        "avatar_url": avatar_url,
        "streak_days": int(streak_days or 0),
        "xp": int(xp or 0),
        "rank": int(rank),
        # Historical rank snapshots do not exist yet, so no fabricated trend is returned.
        "rank_change_label": None,
        "is_me": str(user_id) == str(current_user_id),
        "is_profile_public": True,
    }


def get_global_leaderboard(
    user_id,
    period="week",
    page=1,
    page_size=20,
):
    user_id = _parse_uuid(user_id, "user_id")
    page, page_size, offset = _parse_pagination(page, page_size)
    start_date, end_date = _get_period_dates(period)
    params = _period_params(start_date, end_date)

    with connection.cursor() as cursor:
        cursor.execute(
            LEADERBOARD_CTE
            + """
            SELECT COUNT(*)
            FROM ranked
            """,
            params,
        )
        total_count = int(cursor.fetchone()[0] or 0)

        cursor.execute(
            LEADERBOARD_CTE
            + """
            SELECT
                user_id,
                username,
                display_name,
                avatar_url,
                streak_days,
                xp,
                rank
            FROM ranked
            WHERE row_number > %s
              AND row_number <= %s
            ORDER BY row_number ASC
            """,
            params + [offset, offset + page_size],
        )
        page_rows = cursor.fetchall()

        cursor.execute(
            LEADERBOARD_CTE
            + """
            SELECT
                user_id,
                username,
                display_name,
                avatar_url,
                streak_days,
                xp,
                rank
            FROM ranked
            ORDER BY row_number ASC
            LIMIT 3
            """,
            params,
        )
        top_rows = cursor.fetchall()

        cursor.execute(
            LEADERBOARD_CTE
            + """
            SELECT
                user_id,
                username,
                display_name,
                avatar_url,
                streak_days,
                xp,
                rank
            FROM ranked
            WHERE user_id = %s
            """,
            params + [user_id],
        )
        my_row = cursor.fetchone()

    # The authenticated user may inspect their own score even when they opted out
    # of public ranking. In that case their rank remains private and is null.
    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT COALESCE(SUM(xt.amount), 0)::BIGINT
            FROM public.xp_transactions AS xt
            WHERE xt.user_id = %s
              AND xt.status = 'awarded'
              AND (
                    %s::DATE IS NULL
                    OR COALESCE(
                        xt.source_date,
                        (xt.created_at AT TIME ZONE %s)::DATE
                    ) >= %s::DATE
              )
              AND COALESCE(
                    xt.source_date,
                    (xt.created_at AT TIME ZONE %s)::DATE
              ) <= %s::DATE
            """,
            [
                user_id,
                start_date,
                LEADERBOARD_TIMEZONE,
                start_date,
                LEADERBOARD_TIMEZONE,
                end_date,
            ],
        )
        my_xp = max(int(cursor.fetchone()[0] or 0), 0)

    total_pages = ceil(total_count / page_size) if total_count else 0
    leaders = [
        _serialize_leaderboard_row(row, user_id)
        for row in page_rows
    ]
    podium = [
        _serialize_leaderboard_row(row, user_id)
        for row in top_rows
    ]
    me = (
        _serialize_leaderboard_row(my_row, user_id)
        if my_row
        else None
    )

    return {
        "period": period,
        "period_start": start_date.isoformat() if start_date else None,
        "period_end": end_date.isoformat(),
        "count": total_count,
        "page": page,
        "page_size": page_size,
        "total_pages": total_pages,
        "next_page": page + 1 if page < total_pages else None,
        "previous_page": page - 1 if page > 1 and total_pages else None,
        "summary": {
            "my_rank": me["rank"] if me else None,
            "my_xp": my_xp,
            "active_users": total_count,
            "is_listed": me is not None,
        },
        "me": me,
        "top_three": podium,
        "leaderboard": leaders,
    }
