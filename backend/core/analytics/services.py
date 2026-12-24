from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from django.db import connection
from django.utils import timezone

from goals.services import get_habit_schedule_status


DURATION_UNIT_FACTORS = {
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


def _get_user_profile(user_id):
    """
    Retrieve the authenticated user's basic profile using raw SQL.
    """

    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT
                u.username,
                u.first_name,
                u.last_name,
                p.display_name,
                p.avatar_url,
                p.timezone
            FROM public.users AS u
            LEFT JOIN public.user_profiles AS p
                ON p.user_id = u.id
            WHERE u.id = %s
            """,
            [user_id],
        )

        row = cursor.fetchone()

    if row is None:
        raise ValueError("User profile was not found.")

    (
        username,
        first_name,
        last_name,
        display_name,
        avatar_url,
        timezone_name,
    ) = row

    full_name = " ".join(
        part for part in (first_name, last_name) if part
    ).strip()

    name = (
        (display_name or "").strip()
        or full_name
        or username
    )

    timezone_name = (timezone_name or "UTC").strip() or "UTC"

    try:
        user_timezone = ZoneInfo(timezone_name)

    except (ZoneInfoNotFoundError, ValueError):
        timezone_name = "UTC"
        user_timezone = ZoneInfo("UTC")

    local_now = timezone.now().astimezone(user_timezone)

    return {
        "username": username,
        "name": name,
        "avatar_url": avatar_url,
        "timezone": timezone_name,
        "today": local_now.date(),
    }


def _get_week_start(local_date):
    """
    The project database defines weekdays as:
    0 = Saturday, ..., 6 = Friday.

    Therefore, the dashboard week starts on Saturday.
    """

    days_since_saturday = (local_date.weekday() - 5) % 7

    return local_date - timedelta(days=days_since_saturday)


def _calculate_goal_progress(
    tracking_mode,
    goal_direction,
    target_value,
    goal_unit,
    raw_current_value,
):
    """
    Convert the database aggregate into a dashboard-friendly value.

    Duration is stored in seconds in activity_records.
    Quantity values are aggregated only when their unit matches
    the goal unit.
    Boolean activities are counted as completed records.
    """

    target_value = float(target_value)

    if tracking_mode == "duration":
        seconds = float(raw_current_value or 0)

        normalized_unit = (goal_unit or "").strip().lower()
        factor = DURATION_UNIT_FACTORS.get(normalized_unit)

        if factor is not None:
            current_value = seconds / factor
            current_value_unit = goal_unit
        else:
            current_value = seconds
            current_value_unit = "seconds"

    elif tracking_mode == "boolean":
        current_value = int(raw_current_value or 0)
        current_value_unit = None

    else:
        current_value = float(raw_current_value or 0)
        current_value_unit = goal_unit

    progress_percent = None
    is_target_reached = None

    units_match = current_value_unit == goal_unit

    if (
        goal_direction in ("increase", "maintain")
        and target_value > 0
        and units_match
    ):
        progress_percent = round(
            min((current_value / target_value) * 100, 100),
            2,
        )

        is_target_reached = current_value >= target_value

    return {
        "target_value": target_value,
        "unit": goal_unit,
        "current_value": current_value,
        "current_value_unit": current_value_unit,
        "progress_percent": progress_percent,
        "is_target_reached": is_target_reached,
    }


def _get_active_habits(user_id, today, week_start):
    """
    Retrieve active habits and their currently valid goals.

    Progress includes completed activities that passed backend validation.
    Self-recorded and validated activities are marked as approved.
    """

    month_start = date(today.year, today.month, 1)

    query = """
        SELECT
            h.id,
            h.activity_type_id,
            h.title,
            h.description,
            h.goal_direction,

            at.tracking_mode,

            hg.id,
            hg.period_type,
            hg.target_value,
            hg.unit,
            hg.valid_from,
            hg.valid_to,

            CASE
                WHEN hg.id IS NULL THEN NULL

                WHEN at.tracking_mode = 'duration' THEN (
                    SELECT COALESCE(
                        SUM(ar.duration_seconds),
                        0
                    )
                    FROM public.activity_records AS ar
                    WHERE ar.habit_id = h.id
                      AND ar.user_id = h.user_id
                      AND ar.activity_type_id = h.activity_type_id
                      AND ar.status = 'completed'
                      AND ar.verification_status = 'approved'
                      AND ar.local_date BETWEEN
                          CASE hg.period_type
                              WHEN 'daily' THEN %s::date
                              WHEN 'weekly' THEN %s::date
                              WHEN 'monthly' THEN %s::date
                          END
                          AND %s::date
                )

                WHEN at.tracking_mode IN ('count', 'quantity') THEN (
                    SELECT COALESCE(
                        SUM(ar.quantity),
                        0
                    )
                    FROM public.activity_records AS ar
                    WHERE ar.habit_id = h.id
                      AND ar.user_id = h.user_id
                      AND ar.activity_type_id = h.activity_type_id
                      AND ar.status = 'completed'
                      AND ar.verification_status = 'approved'
                      AND ar.unit = hg.unit
                      AND ar.local_date BETWEEN
                          CASE hg.period_type
                              WHEN 'daily' THEN %s::date
                              WHEN 'weekly' THEN %s::date
                              WHEN 'monthly' THEN %s::date
                          END
                          AND %s::date
                )

                WHEN at.tracking_mode = 'boolean' THEN (
                    SELECT COUNT(ar.id)
                    FROM public.activity_records AS ar
                    WHERE ar.habit_id = h.id
                      AND ar.user_id = h.user_id
                      AND ar.activity_type_id = h.activity_type_id
                      AND ar.status = 'completed'
                      AND ar.verification_status = 'approved'
                      AND ar.local_date BETWEEN
                          CASE hg.period_type
                              WHEN 'daily' THEN %s::date
                              WHEN 'weekly' THEN %s::date
                              WHEN 'monthly' THEN %s::date
                          END
                          AND %s::date
                )

                ELSE NULL
            END AS current_value

        FROM public.habits AS h

        INNER JOIN public.activity_types AS at
            ON at.id = h.activity_type_id

        LEFT JOIN public.habit_goals AS hg
            ON hg.habit_id = h.id
           AND hg.valid_from <= %s
           AND (
                hg.valid_to IS NULL
                OR hg.valid_to >= %s
           )

        WHERE h.user_id = %s
          AND h.status = 'active'
          AND h.start_date <= %s
          AND (
                h.end_date IS NULL
                OR h.end_date >= %s
          )

        ORDER BY
            h.created_at DESC,
            CASE hg.period_type
                WHEN 'daily' THEN 1
                WHEN 'weekly' THEN 2
                WHEN 'monthly' THEN 3
                ELSE 4
            END
    """

    params = [
        # Duration date range
        today,
        week_start,
        month_start,
        today,

        # Quantity/count date range
        today,
        week_start,
        month_start,
        today,

        # Boolean date range
        today,
        week_start,
        month_start,
        today,

        # Valid goal dates
        today,
        today,

        # Habit filters
        user_id,
        today,
        today,
    ]

    with connection.cursor() as cursor:
        cursor.execute(query, params)
        rows = cursor.fetchall()

    habits_by_id = {}

    for row in rows:
        (
            habit_id,
            activity_type_id,
            title,
            description,
            goal_direction,
            tracking_mode,
            goal_id,
            period_type,
            target_value,
            goal_unit,
            valid_from,
            valid_to,
            raw_current_value,
        ) = row

        habit_key = str(habit_id)

        if habit_key not in habits_by_id:
            habits_by_id[habit_key] = {
                "id": habit_key,
                "title": title,
                "description": description,
                "goal_direction": goal_direction,
                "tracking_mode": tracking_mode,
                "activity_type_id": str(activity_type_id),
                "goals": {},
            }

        if goal_id is None:
            continue

        progress = _calculate_goal_progress(
            tracking_mode=tracking_mode,
            goal_direction=goal_direction,
            target_value=target_value,
            goal_unit=goal_unit,
            raw_current_value=raw_current_value,
        )

        habits_by_id[habit_key]["goals"][period_type] = {
            "id": str(goal_id),
            "period_type": period_type,
            "valid_from": valid_from.isoformat(),
            "valid_to": (
                valid_to.isoformat()
                if valid_to
                else None
            ),
            **progress,
        }

        visible_habits = []

    for habit in habits_by_id.values():

        schedule_status = get_habit_schedule_status(
            user_id=user_id,
            habit_id=habit["id"],
        )

        # Do not show habits without an active schedule.
        if not schedule_status:
            continue

        if not schedule_status["is_scheduled"]:
            continue

        # Show habits only on their scheduled weekdays.
        if not schedule_status["is_scheduled_today"]:
            continue

        # Keep schedule information available for the frontend.
        habit["schedule"] = {
            "status": schedule_status["status"],
            "start_time": schedule_status["start_time"],
            "end_time": schedule_status["end_time"],
            "timezone": schedule_status["timezone"],
            "is_scheduled": schedule_status["is_scheduled"],
            "is_scheduled_today": schedule_status["is_scheduled_today"],
        }

        # The frontend uses this field to enable or disable
        # the activity registration button.
        habit["can_log_activity"] = schedule_status[
            "can_log_activity"
        ]

        visible_habits.append(habit)

    return visible_habits

def _get_weekly_activity(user_id, today, week_start):
    """
    Retrieve completed activities for the current Saturday-Friday week.
    Only backend-approved activity records are included.
    """

    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT
                local_date,
                COUNT(*) AS activity_count,
                COALESCE(
                    SUM(duration_seconds),
                    0
                ) AS duration_seconds
            FROM public.activity_records
            WHERE user_id = %s
              AND status = 'completed'
              AND verification_status = 'approved'
              AND local_date BETWEEN %s AND %s
            GROUP BY local_date
            ORDER BY local_date
            """,
            [user_id, week_start, today],
        )

        rows = cursor.fetchall()

    activity_by_date = {
        row[0]: {
            "activity_count": int(row[1]),
            "duration_seconds": int(row[2]),
        }
        for row in rows
    }

    weekly_activity = []

    for day_offset in range(7):
        current_date = week_start + timedelta(days=day_offset)

        day_data = activity_by_date.get(
            current_date,
            {
                "activity_count": 0,
                "duration_seconds": 0,
            },
        )

        weekly_activity.append(
            {
                "date": current_date.isoformat(),
                "activity_count": day_data["activity_count"],
                "duration_seconds": day_data["duration_seconds"],
                "is_today": current_date == today,
            }
        )

    return weekly_activity



def _get_xp_earned_today(user_id, today, timezone_name):
    """Sum awarded XP created within the user's current local calendar day."""

    try:
        user_timezone = ZoneInfo(timezone_name)
    except (ZoneInfoNotFoundError, ValueError):
        user_timezone = ZoneInfo("UTC")

    local_start = datetime.combine(
        today,
        time.min,
        tzinfo=user_timezone,
    )
    local_end = datetime.combine(
        today + timedelta(days=1),
        time.min,
        tzinfo=user_timezone,
    )

    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT COALESCE(SUM(amount), 0)
            FROM public.xp_transactions
            WHERE user_id = %s
              AND status = 'awarded'
              AND created_at >= %s
              AND created_at < %s
            """,
            [user_id, local_start, local_end],
        )
        row = cursor.fetchone()

    return int(row[0] or 0)


def _get_dashboard_active_challenges(user_id):
    """Return the user's joined/owned open and active challenges for dashboard."""

    from challenges.services import get_my_challenges

    result = get_my_challenges(
        user_id=user_id,
        challenge_status=None,
        page=1,
        page_size=50,
    )

    user_id_text = str(user_id)
    active_challenges = []

    for challenge in result.get("challenges", []):
        if challenge.get("status") not in ("open", "active"):
            continue

        is_creator = str(
            (challenge.get("creator") or {}).get("id") or ""
        ) == user_id_text
        participant_status = challenge.get("participant_status")

        # Invitations and users who have left should not appear as active.
        if not is_creator and participant_status not in ("active", "completed"):
            continue

        active_challenges.append(challenge)

    return active_challenges


def get_dashboard_data(user_id):
    """
    Build the main dashboard data for an authenticated user.
    """

    profile = _get_user_profile(user_id)

    today = profile["today"]
    week_start = _get_week_start(today)

    habits = _get_active_habits(
        user_id=user_id,
        today=today,
        week_start=week_start,
    )

    weekly_activity = _get_weekly_activity(
        user_id=user_id,
        today=today,
        week_start=week_start,
    )

    active_challenges = _get_dashboard_active_challenges(user_id)
    xp_earned_today = _get_xp_earned_today(
        user_id=user_id,
        today=today,
        timezone_name=profile["timezone"],
    )

    # Recalculating here also ensures the dashboard never displays an expired
    # cached streak. Longest streak remains historical and is not reset.
    from gamification.services import get_gamification_summary
    gamification_summary = get_gamification_summary(user_id)
    level_data = gamification_summary["level"]
    current_level = int(level_data["level"])
    gamification_data = {
        "total_xp": gamification_summary["total_xp"],
        "level": current_level,
        "level_title": level_data["name"],
        "xp_in_current_level": level_data["xp_in_current_level"],
        "xp_required_for_next_level": level_data["xp_required_for_next_level"],
        "xp_remaining_to_next_level": level_data["xp_remaining_to_next_level"],
        "next_level": (
            current_level + 1
            if not level_data["is_max_level"]
            else None
        ),
        "progress_percent": level_data["progress_percent"],
        "is_max_level": level_data["is_max_level"],
    }

    completed_activities_today = 0
    total_duration_seconds_today = 0

    for day in weekly_activity:
        if day["is_today"]:
            completed_activities_today = day["activity_count"]
            total_duration_seconds_today = day["duration_seconds"]
            break

    daily_goals = [
        habit["goals"]["daily"]
        for habit in habits
        if "daily" in habit["goals"]
    ]

    daily_goals_reached = sum(
        1
        for goal in daily_goals
        if goal["is_target_reached"] is True
    )

    # The dashboard's latest-badges card consumes the same badge ledger as
    # the dedicated achievements page. Sync is idempotent and awards XP once.
    latest_badges = []
    try:
        from gamification.achievements import get_recent_user_achievements

        latest_badges = get_recent_user_achievements(user_id, limit=3)
    except Exception:
        # The dashboard's core habit and activity data should remain available
        # if the optional achievement migration has not been applied yet.
        import logging
        logging.getLogger(__name__).exception(
            "Failed to load latest achievement badges for dashboard."
        )

    return {
        "date": today.isoformat(),
        "timezone": profile["timezone"],
        "latest_badges": latest_badges,
        "active_challenges": active_challenges,
        "streak": gamification_summary["streak"],
        "gamification": gamification_data,

        "user": {
            "id": str(user_id),
            "name": profile["name"],
            "avatar_url": profile["avatar_url"],
        },

        "summary": {
            "active_habits_count": len(habits),
            "daily_goals_count": len(daily_goals),
            "daily_goals_reached": daily_goals_reached,
            "completed_activities_today": (
                completed_activities_today
            ),
            "total_duration_seconds_today": (
                total_duration_seconds_today
            ),
            "xp_earned_today": xp_earned_today,
            "active_challenges_count": len(active_challenges),
        },

        "habits": habits,
        "weekly_activity": weekly_activity,
    }