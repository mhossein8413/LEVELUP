"""Adaptive, evidence-based streak rescue services.

A rescue never fabricates an activity record. It adds one explicitly marked
protected date to the streak calendar only after a real, validated activity
meets a personalized micro-mission.
"""

import json
from datetime import date, datetime, time, timedelta
from decimal import Decimal, InvalidOperation, ROUND_CEILING
from uuid import UUID
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from django.db import connection, transaction
from django.utils import timezone


RESCUE_RULE_CODE = "streak_rescue_completed"
RESCUE_COOLDOWN_DAYS = 30
MIN_STREAK_TO_RESCUE = 3
HISTORY_DAYS = 14

DURATION_UNIT_FACTORS = {
    "second": 1, "seconds": 1, "sec": 1, "s": 1, "ثانیه": 1,
    "minute": 60, "minutes": 60, "min": 60, "mins": 60, "دقیقه": 60,
    "hour": 3600, "hours": 3600, "hr": 3600, "h": 3600, "ساعت": 3600,
}


def _uuid(value, field="user_id"):
    try:
        return str(UUID(str(value)))
    except (ValueError, TypeError, AttributeError):
        raise ValueError(f"{field} معتبر نیست.")


def _user_clock(cursor, user_id):
    cursor.execute(
        "SELECT timezone FROM public.user_profiles WHERE user_id = %s",
        [user_id],
    )
    row = cursor.fetchone()
    timezone_name = (row[0] if row and row[0] else "UTC")
    try:
        tz = ZoneInfo(timezone_name)
    except (ZoneInfoNotFoundError, ValueError):
        timezone_name = "UTC"
        tz = ZoneInfo("UTC")
    local_now = timezone.now().astimezone(tz)
    return timezone_name, tz, local_now, local_now.date()


def _project_weekday(value):
    """Database convention: 0=Saturday, ..., 6=Friday."""
    return (value.weekday() + 2) % 7


def _load_effective_dates(cursor, user_id):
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
    return [row[0] for row in cursor.fetchall()]


def _run_ending_on(dates, end_date):
    date_set = set(dates)
    length = 0
    cursor_date = end_date
    while cursor_date in date_set:
        length += 1
        cursor_date -= timedelta(days=1)
    return length


def _duration_factor(unit):
    return DURATION_UNIT_FACTORS.get((unit or "").strip().lower())


def _ceil_decimal(value, places=0):
    quantum = Decimal("1").scaleb(-places)
    return value.quantize(quantum, rounding=ROUND_CEILING)


def _build_personalized_mission(cursor, user_id, today):
    """Rank eligible habits and create a small task from the user's own history."""
    weekday = _project_weekday(today)
    cursor.execute(
        """
        SELECT
            h.id,
            h.activity_type_id,
            h.title,
            h.goal_direction,
            at.name,
            at.tracking_mode,
            at.default_unit,
            hg.target_value,
            hg.unit,
            ARRAY(
                SELECT hs.weekday
                FROM public.habit_schedules AS hs
                WHERE hs.habit_id = h.id
                  AND hs.is_active = TRUE
            ) AS scheduled_weekdays
        FROM public.habits AS h
        INNER JOIN public.activity_types AS at
            ON at.id = h.activity_type_id
        INNER JOIN LATERAL (
            SELECT target_value, unit
            FROM public.habit_goals
            WHERE habit_id = h.id
              AND period_type = 'daily'
              AND valid_from <= %s
              AND (valid_to IS NULL OR valid_to >= %s)
            ORDER BY valid_from DESC, created_at DESC
            LIMIT 1
        ) AS hg ON TRUE
        WHERE h.user_id = %s
          AND h.status = 'active'
          AND h.goal_direction IN ('increase', 'maintain')
          AND h.start_date <= %s
          AND (h.end_date IS NULL OR h.end_date >= %s)
          AND EXISTS (
              SELECT 1
              FROM public.habit_schedules AS hs
              WHERE hs.habit_id = h.id
                AND hs.is_active = TRUE
                AND hs.weekday = %s
          )
          AND NOT EXISTS (
              SELECT 1
              FROM public.activity_records AS ar
              WHERE ar.user_id = h.user_id
                AND ar.habit_id = h.id
                AND ar.local_date = %s
                AND ar.status = 'completed'
          )
        ORDER BY h.created_at ASC
        """,
        [today, today, user_id, today, today, weekday, today],
    )
    habit_rows = cursor.fetchall()
    candidates = []

    history_start = today - timedelta(days=HISTORY_DAYS)
    for row in habit_rows:
        (
            habit_id, activity_type_id, title, goal_direction, activity_type_name,
            tracking_mode, default_unit, target_value, goal_unit,
            scheduled_weekdays,
        ) = row
        target = Decimal(str(target_value or 0))
        if target <= 0:
            continue
        unit = goal_unit or default_unit
        if tracking_mode in ("count", "quantity") and unit != default_unit:
            continue

        cursor.execute(
            """
            SELECT local_date, duration_seconds, quantity, unit
            FROM public.activity_records
            WHERE user_id = %s
              AND habit_id = %s
              AND local_date >= %s
              AND local_date < %s
              AND status = 'completed'
              AND verification_status = 'approved'
            ORDER BY local_date ASC, created_at ASC
            """,
            [user_id, habit_id, history_start, today],
        )
        history_rows = cursor.fetchall()
        active_dates = {item[0] for item in history_rows}

        schedule_set = {int(day) for day in (scheduled_weekdays or [])}
        expected_days = [
            history_start + timedelta(days=offset)
            for offset in range(HISTORY_DAYS)
            if _project_weekday(history_start + timedelta(days=offset)) in schedule_set
        ]
        scheduled_count = max(len(expected_days), 1)
        adherence = min(len(active_dates) / scheduled_count, 1.0)

        last_date = max(active_dates) if active_dates else None
        days_since_last = (today - last_date).days if last_date else HISTORY_DAYS
        recency = max(0.0, 1.0 - min(days_since_last, HISTORY_DAYS) / HISTORY_DAYS)

        if tracking_mode == "duration":
            factor = _duration_factor(unit)
            if factor is None:
                continue
            target_seconds = int((target * Decimal(factor)).to_integral_value(rounding=ROUND_CEILING))
            observed = [Decimal(int(item[1] or 0)) for item in history_rows if item[1] is not None]
            median_seconds = sorted(observed)[len(observed) // 2] if observed else Decimal(target_seconds)
            reference_seconds = min(Decimal(target_seconds), median_seconds)
            raw_seconds = reference_seconds * Decimal("0.35")
            floor_seconds = min(target_seconds, 300)
            required_seconds = int(
                min(
                    Decimal(target_seconds),
                    max(Decimal(floor_seconds), _ceil_decimal(raw_seconds / Decimal(300)) * Decimal(300)),
                )
            )
            required_seconds = max(1, required_seconds)
            capacity = min(float(median_seconds / Decimal(target_seconds)), 1.0) if target_seconds else 0.0
            # habit_goals.target_value is NUMERIC(12,2). Round the displayed
            # amount upward so converting the stored goal back to seconds can
            # never fall below the actual rescue threshold (especially for hours).
            required_display_value = _ceil_decimal(
                Decimal(required_seconds) / Decimal(factor),
                2,
            )
            plan = {
                "tracking_mode": "duration",
                "unit": unit,
                "goal_target_value": float(target),
                "required_duration_seconds": required_seconds,
                "required_display_value": float(required_display_value),
            }
            mission_text = f"حداقل {required_display_value.normalize():g} {unit} فعالیت واقعی ثبت کن."

        elif tracking_mode in ("count", "quantity"):
            matching = [
                Decimal(str(item[2]))
                for item in history_rows
                if item[2] is not None and item[3] == unit
            ]
            median_quantity = sorted(matching)[len(matching) // 2] if matching else target
            reference_quantity = min(target, median_quantity)
            required_quantity = min(
                target,
                max(min(Decimal("1"), target), _ceil_decimal(reference_quantity * Decimal("0.35"), 2)),
            )
            capacity = min(float(median_quantity / target), 1.0) if target else 0.0
            plan = {
                "tracking_mode": tracking_mode,
                "unit": unit,
                "goal_target_value": float(target),
                "required_quantity": float(required_quantity),
            }
            mission_text = f"حداقل {required_quantity.normalize():g} {unit} از این فعالیت ثبت کن."

        elif tracking_mode == "boolean":
            required_records = 1
            capacity = 1.0 if active_dates else 0.5
            plan = {
                "tracking_mode": "boolean",
                "unit": None,
                "goal_target_value": float(target),
                "required_completed_records": required_records,
            }
            mission_text = "یک نوبت واقعی از این عادت را انجام بده و ثبت کن."

        else:
            continue

        # A transparent weighted score: consistency 45%, recency 25%,
        # demonstrated capacity 30%. We deliberately do not use XP or streak
        # length as ranking inputs, so the system cannot prefer high-reward tasks.
        score = round((adherence * 45) + (recency * 25) + (capacity * 30), 2)
        reason_parts = [
            f"در {HISTORY_DAYS} روز اخیر {len(active_dates)} روز این عادت را ثبت کرده‌ای",
            f"میزان پایبندی برنامه‌ای {round(adherence * 100)}٪ بوده",
        ]
        if last_date:
            reason_parts.append(f"آخرین ثبت آن {days_since_last} روز پیش بوده")
        has_recent_history = bool(active_dates)
        if not has_recent_history:
            reason_parts.append("برای این عادت در ۱۴ روز اخیر سابقه ثبت‌شده‌ای نداریم؛ این پیشنهاد با اطمینان پایین ارائه می‌شود")
        reason = "؛ ".join(reason_parts) + "."

        candidates.append({
            "habit_id": str(habit_id),
            "activity_type_id": str(activity_type_id),
            "habit_title": title,
            "activity_type_name": activity_type_name,
            "tracking_mode": tracking_mode,
            "goal_direction": goal_direction,
            "target_value": float(target),
            "unit": unit,
            "score": score,
            "adherence_percent": round(adherence * 100, 2),
            "confidence": "normal" if has_recent_history else "low",
            "confidence_label": "بر اساس سابقه ثبت‌شده" if has_recent_history else "اطمینان پایین؛ بدون سابقه اخیر",
            "reason": reason,
            "mission_text": mission_text,
            "plan_data": plan,
        })

    if not candidates:
        return None

    candidates.sort(
        key=lambda item: (
            item["confidence"] == "normal",
            item["score"],
            item["adherence_percent"],
            item["habit_title"],
        ),
        reverse=True,
    )
    return candidates[0]


def _get_active_rescue(cursor, user_id, now):
    cursor.execute(
        """
        UPDATE public.streak_rescue_challenges
        SET status = 'expired'
        WHERE user_id = %s
          AND status IN ('offered', 'accepted')
          AND expires_at <= %s
        """,
        [user_id, now],
    )
    cursor.execute(
        """
        SELECT
            id, trigger_date, protected_date, current_streak_at_trigger,
            target_habit_id, title, description, status, reward_xp,
            expires_at, accepted_at, completed_at, plan_data
        FROM public.streak_rescue_challenges
        WHERE user_id = %s
          AND status IN ('offered', 'accepted')
          AND expires_at > %s
        ORDER BY created_at DESC
        LIMIT 1
        """,
        [user_id, now],
    )
    return cursor.fetchone()


def _serialize_rescue_row(row):
    if not row:
        return None
    (
        rescue_id, trigger_date, protected_date, streak_at_trigger,
        target_habit_id, title, description, status, reward_xp,
        expires_at, accepted_at, completed_at, plan_data,
    ) = row
    return {
        "id": str(rescue_id),
        "trigger_date": trigger_date.isoformat(),
        "protected_date": protected_date.isoformat() if protected_date else None,
        "streak_at_trigger": int(streak_at_trigger),
        "target_habit_id": str(target_habit_id) if target_habit_id else None,
        "title": title,
        "description": description,
        "status": status,
        "reward_xp": int(reward_xp),
        "expires_at": expires_at.isoformat(),
        "accepted_at": accepted_at.isoformat() if accepted_at else None,
        "completed_at": completed_at.isoformat() if completed_at else None,
        "mission": plan_data or {},
    }


def get_streak_rescue_state(user_id):
    user_id = _uuid(user_id)
    with transaction.atomic():
        with connection.cursor() as cursor:
            timezone_name, user_tz, local_now, today = _user_clock(cursor, user_id)
            active_row = _get_active_rescue(cursor, user_id, timezone.now())
            if active_row:
                active_plan = active_row[12] or {}
                return {
                    "mode": active_plan.get("rescue_mode", "repair"),
                    "state": active_row[7],
                    "eligible": True,
                    "timezone": timezone_name,
                    "today": today.isoformat(),
                    "rescue": _serialize_rescue_row(active_row),
                    "recommendation": (active_row[12] or {}).get("recommendation"),
                }

            cursor.execute(
                """
                SELECT id, status
                FROM public.streak_rescue_challenges
                WHERE user_id = %s
                  AND trigger_date = %s
                LIMIT 1
                """,
                [user_id, today],
            )
            today_rescue_row = cursor.fetchone()
            if today_rescue_row and today_rescue_row[1] in ("dismissed", "expired"):
                return {
                    "mode": "repair",
                    "state": today_rescue_row[1],
                    "eligible": False,
                    "timezone": timezone_name,
                    "today": today.isoformat(),
                    "rescue": None,
                    "recommendation": None,
                    "message": (
                        "پیشنهاد نجات امروز قبلاً رد شده است."
                        if today_rescue_row[1] == "dismissed"
                        else "مهلت پیشنهاد نجات امروز به پایان رسیده است."
                    ),
                }

            effective_dates = _load_effective_dates(cursor, user_id)
            last_qualifying_date = effective_dates[-1] if effective_dates else None
            if last_qualifying_date is None:
                return {
                    "mode": "new",
                    "state": "new",
                    "eligible": False,
                    "timezone": timezone_name,
                    "today": today.isoformat(),
                    "rescue": None,
                    "recommendation": None,
                    "message": "برای ساخت اولین زنجیره، یک فعالیت معتبر ثبت کن.",
                }

            gap = (today - last_qualifying_date).days
            if gap == 0:
                return {
                    "mode": "safe",
                    "state": "safe",
                    "eligible": False,
                    "timezone": timezone_name,
                    "today": today.isoformat(),
                    "last_qualifying_date": last_qualifying_date.isoformat(),
                    "rescue": None,
                    "recommendation": None,
                    "message": "فعالیت امروز ثبت شده و زنجیره برای امروز امن است.",
                }

            if gap == 1:
                candidate = _build_personalized_mission(cursor, user_id, today)
                return {
                    "mode": "protect",
                    "state": "at_risk",
                    "eligible": bool(candidate),
                    "timezone": timezone_name,
                    "today": today.isoformat(),
                    "last_qualifying_date": last_qualifying_date.isoformat(),
                    "protected_date": last_qualifying_date.isoformat(),
                    "streak_at_trigger": _run_ending_on(effective_dates, last_qualifying_date),
                    "rescue": None,
                    "recommendation": candidate,
                    "message": "برای جلوگیری از قطع‌شدن زنجیره، مأموریت کوتاه امروز را انجام بده.",
                }

            if gap != 2:
                return {
                    "mode": "broken",
                    "state": "broken",
                    "eligible": False,
                    "timezone": timezone_name,
                    "today": today.isoformat(),
                    "last_qualifying_date": last_qualifying_date.isoformat(),
                    "rescue": None,
                    "recommendation": None,
                    "message": "بیش از یک روز از دست رفته است؛ امکان احیای این زنجیره وجود ندارد، اما می‌توانی زنجیره جدیدی شروع کنی.",
                }

            streak_before_gap = _run_ending_on(effective_dates, last_qualifying_date)
            if streak_before_gap < MIN_STREAK_TO_RESCUE:
                return {
                    "mode": "broken",
                    "state": "broken",
                    "eligible": False,
                    "timezone": timezone_name,
                    "today": today.isoformat(),
                    "last_qualifying_date": last_qualifying_date.isoformat(),
                    "rescue": None,
                    "recommendation": None,
                    "message": f"برای استفاده از نجات هوشمند، زنجیره قبل از روز ازدست‌رفته باید حداقل {MIN_STREAK_TO_RESCUE} روز باشد.",
                }

            cursor.execute(
                """
                SELECT 1
                FROM public.streak_rescue_challenges
                WHERE user_id = %s
                  AND status = 'completed'
                  AND completed_at >= %s - INTERVAL '30 days'
                LIMIT 1
                """,
                [user_id, timezone.now()],
            )
            cooldown_active = cursor.fetchone() is not None
            candidate = None if cooldown_active else _build_personalized_mission(cursor, user_id, today)
            if cooldown_active:
                message = "در ۳۰ روز گذشته یک نجات موفق استفاده کرده‌ای؛ این بار باید زنجیره را بدون نجات دوباره بسازی."
            elif candidate:
                message = "فقط یک روز از دست رفته است. مأموریت شخصی‌سازی‌شده می‌تواند زنجیره را احیا کند."
            else:
                message = "برای امروز عادت برنامه‌ریزی‌شده و واجد شرایطی برای مأموریت نجات پیدا نشد."

            return {
                "mode": "repair",
                "state": "rescue_available" if candidate else "broken",
                "eligible": bool(candidate),
                "timezone": timezone_name,
                "today": today.isoformat(),
                "last_qualifying_date": last_qualifying_date.isoformat(),
                "protected_date": (today - timedelta(days=1)).isoformat(),
                "streak_at_trigger": streak_before_gap,
                "cooldown_active": cooldown_active,
                "rescue": None,
                "recommendation": candidate,
                "message": message,
            }


def _rescue_goal_target(plan_data):
    tracking_mode = plan_data.get("tracking_mode")
    if tracking_mode == "duration":
        value = plan_data.get("required_display_value")
        unit = plan_data.get("unit")
    elif tracking_mode in ("count", "quantity"):
        value = plan_data.get("required_quantity")
        unit = plan_data.get("unit")
    elif tracking_mode == "boolean":
        value = 1
        unit = None
    else:
        raise ValueError("نوع مأموریت نجات پشتیبانی نمی‌شود.")

    try:
        target = Decimal(str(value))
    except (InvalidOperation, TypeError, ValueError):
        raise ValueError("هدف مأموریت نجات معتبر نیست.")
    if not target.is_finite() or target <= 0:
        raise ValueError("هدف مأموریت نجات باید بزرگ‌تر از صفر باشد.")
    return target, unit


def _create_one_day_rescue_habit(
    cursor,
    *,
    user_id,
    rescue_id,
    source_habit_id,
    trigger_date,
    plan_data,
    local_now,
):
    """Create a private one-day habit, daily goal and today's time window."""
    existing = plan_data.get("auto_created_habit")
    if existing and existing.get("id"):
        return existing, plan_data

    cursor.execute(
        """
        SELECT h.activity_type_id, h.title, h.goal_direction,
               at.tracking_mode, at.default_unit
        FROM public.habits AS h
        INNER JOIN public.activity_types AS at
            ON at.id = h.activity_type_id
        WHERE h.id = %s AND h.user_id = %s
        """,
        [source_habit_id, user_id],
    )
    source = cursor.fetchone()
    if source:
        activity_type_id, source_title, goal_direction, tracking_mode, default_unit = source
    else:
        activity_type_id = plan_data.get("activity_type_id")
        if not activity_type_id:
            raise ValueError("نوع فعالیت پیشنهاد نجات پیدا نشد.")
        cursor.execute(
            """
            SELECT name, tracking_mode, default_unit
            FROM public.activity_types
            WHERE id = %s AND is_active = TRUE
            """,
            [activity_type_id],
        )
        activity_type = cursor.fetchone()
        if not activity_type:
            raise ValueError("نوع فعالیت مأموریت نجات دیگر فعال نیست.")
        source_title = (plan_data.get("recommendation") or {}).get("habit_title") or activity_type[0]
        goal_direction = "increase"
        tracking_mode, default_unit = activity_type[1], activity_type[2]

    if str(plan_data.get("tracking_mode")) != str(tracking_mode):
        raise ValueError("نوع ثبت فعالیت عادت پیشنهادی تغییر کرده است؛ لطفاً پیشنهاد جدید بگیر.")

    goal_target, goal_unit = _rescue_goal_target(plan_data)
    if tracking_mode == "boolean":
        goal_unit = None
    elif tracking_mode == "duration":
        goal_unit = goal_unit or default_unit
        if _duration_factor(goal_unit) is None:
            raise ValueError("واحد زمانی هدف مأموریت پشتیبانی نمی‌شود.")
    else:
        goal_unit = goal_unit or default_unit
        # Count/quantity activities are stored with the activity type's
        # default unit by tracking.services._prepare_activity_measurement.
        if goal_unit != default_unit:
            raise ValueError("واحد هدف مأموریت با نوع فعالیت هماهنگ نیست.")

    local_date = trigger_date
    local_start = local_now.time().replace(microsecond=0)
    local_end = time(23, 59, 59)
    if local_start >= local_end:
        raise ValueError("زمان کافی برای اجرای مأموریت امروز باقی نمانده است.")

    title_base = str(source_title or "مأموریت استمرار").strip()
    habit_title = f"{title_base[:130]} - نجات استمرار"
    description = (
        "این عادت به‌صورت خودکار و فقط برای امروز، برای تکمیل مأموریت نجات زنجیره استمرار ساخته شده است."
    )

    cursor.execute(
        """
        INSERT INTO public.habits (
            user_id, activity_type_id, title, description,
            goal_direction, visibility, start_date, end_date, status
        )
        VALUES (%s, %s, %s, %s, %s, 'private', %s, %s, 'active')
        RETURNING id
        """,
        [
            user_id, activity_type_id, habit_title, description,
            goal_direction, local_date, local_date,
        ],
    )
    habit_id = cursor.fetchone()[0]

    cursor.execute(
        """
        INSERT INTO public.habit_goals (
            habit_id, period_type, target_value, unit, valid_from, valid_to
        )
        VALUES (%s, 'daily', %s, %s, %s, %s)
        """,
        [habit_id, goal_target, goal_unit, local_date, local_date],
    )

    cursor.execute(
        """
        INSERT INTO public.habit_schedules (
            habit_id, weekday, start_time, end_time, is_active
        )
        VALUES (%s, %s, %s, %s, TRUE)
        """,
        [habit_id, _project_weekday(local_date), local_start, local_end],
    )

    auto_habit = {
        "id": str(habit_id),
        "title": habit_title,
        "activity_type_id": str(activity_type_id),
        "tracking_mode": tracking_mode,
        "goal_target_value": float(goal_target),
        "unit": goal_unit,
        "start_date": local_date.isoformat(),
        "end_date": local_date.isoformat(),
        "weekday": _project_weekday(local_date),
        "start_time": local_start.isoformat(),
        "end_time": local_end.isoformat(),
        "schedule_is_one_day": True,
    }
    updated_plan = dict(plan_data)
    updated_plan["activity_type_id"] = str(activity_type_id)
    updated_plan["source_habit_id"] = str(source_habit_id)
    updated_plan["auto_created_habit"] = auto_habit

    cursor.execute(
        """
        UPDATE public.streak_rescue_challenges
        SET target_habit_id = %s,
            plan_data = %s::jsonb
        WHERE id = %s AND user_id = %s
        """,
        [habit_id, json.dumps(updated_plan, ensure_ascii=False), rescue_id, user_id],
    )
    return auto_habit, updated_plan


@transaction.atomic
def create_streak_rescue_offer(user_id):
    user_id = _uuid(user_id)
    with connection.cursor() as cursor:
        cursor.execute("SELECT id FROM public.users WHERE id = %s FOR UPDATE", [user_id])
        if cursor.fetchone() is None:
            raise ValueError("حساب کاربری پیدا نشد.")

        state = get_streak_rescue_state(user_id)
        if state.get("rescue"):
            return state["rescue"]
        rescue_mode = state.get("mode")
        if rescue_mode not in ("protect", "repair") or not state.get("eligible"):
            raise ValueError(state.get("message") or "در حال حاضر شرایط نجات استریک را نداری.")

        today = date.fromisoformat(state["today"])
        recommendation = state["recommendation"]
        protected_date = date.fromisoformat(
            state.get("protected_date") or state["last_qualifying_date"]
        )
        timezone_name = state["timezone"]
        try:
            user_tz = ZoneInfo(timezone_name)
        except (ZoneInfoNotFoundError, ValueError):
            user_tz = ZoneInfo("UTC")
        expires_at = datetime.combine(today, time.max).replace(tzinfo=user_tz)

        if rescue_mode == "repair":
            cursor.execute(
                "SELECT xp_amount FROM public.xp_reward_rules WHERE rule_code = %s AND is_active = TRUE LIMIT 1",
                [RESCUE_RULE_CODE],
            )
            rule = cursor.fetchone()
            reward_xp = int(rule[0]) if rule else 0
            if reward_xp <= 0:
                raise ValueError("قانون پاداش نجات استریک در تنظیمات XP فعال نیست.")
        else:
            # Protection keeps an unbroken streak alive, so it does not pay a
            # separate rescue reward; the normal activity/streak rules still apply.
            reward_xp = 0

        mission = dict(recommendation["plan_data"])
        mission["algorithm_version"] = "adaptive_micro_mission_v2"
        mission["rescue_mode"] = rescue_mode
        mission["activity_type_id"] = recommendation.get("activity_type_id")
        mission["source_habit_id"] = recommendation["habit_id"]
        mission["recommendation"] = {
            "score": recommendation["score"],
            "adherence_percent": recommendation["adherence_percent"],
            "confidence": recommendation.get("confidence", "normal"),
            "confidence_label": recommendation.get("confidence_label", ""),
            "reason": recommendation["reason"],
            "mission_text": recommendation["mission_text"],
            "activity_type_name": recommendation["activity_type_name"],
            "habit_title": recommendation["habit_title"],
        }
        mission["protected_date"] = protected_date.isoformat()

        title = f"ماموریت نجات استریک: {recommendation['habit_title']}"
        description = (
            f"برای {'حفظ' if rescue_mode == 'protect' else 'احیای'} زنجیره استمرار، "
            f"{recommendation['mission_text']} این مأموریت فقط برای امروز فعال است."
        )
        cursor.execute(
            """
            INSERT INTO public.streak_rescue_challenges (
                user_id, trigger_date, current_streak_at_trigger,
                target_habit_id, title, description, status, reward_xp,
                expires_at, protected_date, strategy_code, plan_data
            )
            VALUES (%s, %s, %s, %s, %s, %s, 'offered', %s, %s, %s,
                    %s, %s::jsonb)
            ON CONFLICT (user_id, trigger_date) DO NOTHING
            RETURNING id, trigger_date, protected_date,
                      current_streak_at_trigger, target_habit_id,
                      title, description, status, reward_xp, expires_at,
                      accepted_at, completed_at, plan_data
            """,
            [
                user_id, today, state.get("streak_at_trigger") or 1,
                recommendation["habit_id"], title, description,
                reward_xp, expires_at, protected_date,
                "adaptive_protect_v1" if rescue_mode == "protect" else "adaptive_micro_mission_v2",
                json.dumps(mission, ensure_ascii=False),
            ],
        )
        row = cursor.fetchone()
        if row is None:
            existing = _get_active_rescue(cursor, user_id, timezone.now())
            if existing:
                return _serialize_rescue_row(existing)
            raise ValueError("برای امروز قبلاً یک مأموریت نجات ساخته شده است.")

        cursor.execute(
            """
            INSERT INTO public.notifications (user_id, type, title, body, payload)
            VALUES (%s, 'streak_rescue_offer', %s, %s, %s::jsonb)
            """,
            [
                user_id,
                "یک مأموریت خودکار برای استمرار آماده است",
                description,
                json.dumps({"rescue_id": str(row[0]), "protected_date": protected_date.isoformat()}, ensure_ascii=False),
            ],
        )
        return _serialize_rescue_row(row)


@transaction.atomic
def accept_streak_rescue_offer(user_id, rescue_id):
    user_id = _uuid(user_id)
    rescue_id = _uuid(rescue_id, "rescue_id")
    now = timezone.now()
    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT id, status, expires_at, target_habit_id,
                   trigger_date, plan_data
            FROM public.streak_rescue_challenges
            WHERE id = %s AND user_id = %s
            FOR UPDATE
            """,
            [rescue_id, user_id],
        )
        row = cursor.fetchone()
        if not row:
            raise ValueError("ماموریت نجات پیدا نشد.")

        _, current_status, expires_at, source_or_rescue_habit_id, trigger_date, plan_data = row
        plan_data = plan_data or {}
        if current_status not in ("offered", "accepted"):
            raise ValueError("این ماموریت دیگر قابل پذیرش نیست.")
        if expires_at <= now:
            cursor.execute(
                "UPDATE public.streak_rescue_challenges SET status = 'expired' WHERE id = %s",
                [rescue_id],
            )
            raise ValueError("مهلت این ماموریت به پایان رسیده است.")

        timezone_name, user_tz, local_now, today = _user_clock(cursor, user_id)
        if today != trigger_date:
            raise ValueError("این مأموریت فقط در تاریخ ثبت‌شده و تا پایان همان روز قابل فعال‌سازی است.")

        # When this is a legacy offer without source_habit_id in plan_data,
        # target_habit_id still points to the original suggested habit.
        source_habit_id = plan_data.get("source_habit_id") or str(source_or_rescue_habit_id)
        auto_habit, updated_plan = _create_one_day_rescue_habit(
            cursor,
            user_id=user_id,
            rescue_id=rescue_id,
            source_habit_id=source_habit_id,
            trigger_date=trigger_date,
            plan_data=plan_data,
            local_now=local_now,
        )

        cursor.execute(
            """
            UPDATE public.streak_rescue_challenges
            SET status = 'accepted',
                accepted_at = COALESCE(accepted_at, NOW()),
                target_habit_id = %s,
                plan_data = %s::jsonb
            WHERE id = %s AND user_id = %s
            RETURNING accepted_at
            """,
            [auto_habit["id"], json.dumps(updated_plan, ensure_ascii=False), rescue_id, user_id],
        )
        accepted_at = cursor.fetchone()[0]
        return {
            "id": rescue_id,
            "status": "accepted",
            "accepted_at": accepted_at.isoformat(),
            "auto_created_habit": auto_habit,
        }


@transaction.atomic
def complete_streak_rescue_mission(user_id, rescue_id):
    """Self-attest a completed micro-mission with one click and record it through
    the normal activity/reward pipeline. No arbitrary values are accepted from the client.
    """
    user_id = _uuid(user_id)
    rescue_id = _uuid(rescue_id, "rescue_id")

    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT id, status, expires_at, trigger_date, target_habit_id,
                   reward_xp, plan_data, title
            FROM public.streak_rescue_challenges
            WHERE id = %s AND user_id = %s
            """,
            [rescue_id, user_id],
        )
        row = cursor.fetchone()
        if not row:
            raise ValueError("ماموریت نجات پیدا نشد.")

        # Do not lock the rescue row here. create_activity_record locks the
        # habit and then the user before complete_rescue_for_activity locks
        # the rescue row. Keeping the same lock order prevents deadlocks with
        # a normal activity submission for this temporary rescue habit.
        _, current_status, expires_at, trigger_date, habit_id, reward_xp, plan_data, rescue_title = row
        if current_status == "completed":
            return {
                "id": rescue_id,
                "status": "completed",
                "already_completed": True,
                "reward_xp": int(reward_xp),
            }
        if current_status != "accepted":
            raise ValueError("ابتدا باید مأموریت نجات را فعال کنی.")
        if expires_at <= timezone.now():
            raise ValueError("مهلت این مأموریت به پایان رسیده است.")

        _, _, _, today = _user_clock(cursor, user_id)
        if today != trigger_date:
            raise ValueError("این مأموریت فقط تا پایان امروز قابل تکمیل است.")
        if not habit_id:
            raise ValueError("عادت خودکار مأموریت پیدا نشد. پیشنهاد را دوباره فعال کن.")

        plan_data = plan_data or {}
        auto_habit = plan_data.get("auto_created_habit") or {}
        activity_type_id = plan_data.get("activity_type_id") or auto_habit.get("activity_type_id")
        if not activity_type_id:
            raise ValueError("نوع فعالیت مأموریت نجات مشخص نیست.")

        activity_data = {
            "activity_type_id": str(activity_type_id),
            "habit_id": str(habit_id),
            "title": auto_habit.get("title") or rescue_title,
            "outcome": "success",
            "note": "تکمیل مأموریت نجات با تأیید کاربر و ثبت خودکار مقدار هدف از پیش تعیین‌شده.",
        }
        tracking_mode = plan_data.get("tracking_mode")
        target_value = Decimal(str(auto_habit.get("goal_target_value") or 0))
        if tracking_mode == "duration":
            factor = _duration_factor(auto_habit.get("unit") or plan_data.get("unit"))
            if factor is None or target_value <= 0:
                raise ValueError("هدف زمانی مأموریت نجات معتبر نیست.")
            duration_seconds = int((target_value * Decimal(factor)).to_integral_value(rounding=ROUND_CEILING))
            activity_data["duration_minutes"] = float(Decimal(duration_seconds) / Decimal(60))
        elif tracking_mode in ("count", "quantity"):
            if target_value <= 0:
                raise ValueError("هدف عددی مأموریت نجات معتبر نیست.")
            activity_data["quantity"] = float(target_value)
            activity_data["unit"] = auto_habit.get("unit") or plan_data.get("unit")
        elif tracking_mode == "boolean":
            activity_data["completed"] = True
        else:
            raise ValueError("نوع ثبت فعالیت مأموریت پشتیبانی نمی‌شود.")

        from tracking.services import create_activity_record

        activity = create_activity_record(user_id, activity_data)
        rescue_result = activity.get("streak_rescue") or {}
        if rescue_result.get("status") != "completed":
            raise ValueError("فعالیت ثبت شد اما شرط مأموریت نجات کامل نشد؛ عملیات بازگردانی شد.")

        return {
            "id": rescue_id,
            "status": "completed",
            "already_completed": False,
            "reward_xp": int(rescue_result.get("reward_xp", 0)),
            "protected_date": rescue_result.get("protected_date"),
            "activity": activity,
            "streak": activity.get("streak"),
            "xp": activity.get("xp"),
        }


@transaction.atomic
def dismiss_streak_rescue_offer(user_id, rescue_id):
    user_id = _uuid(user_id)
    rescue_id = _uuid(rescue_id, "rescue_id")
    with connection.cursor() as cursor:
        cursor.execute(
            """
            UPDATE public.streak_rescue_challenges
            SET status = 'dismissed'
            WHERE id = %s AND user_id = %s
              AND status IN ('offered', 'accepted')
            RETURNING id
            """,
            [rescue_id, user_id],
        )
        if cursor.fetchone() is None:
            raise ValueError("ماموریت قابل ردکردن پیدا نشد.")
    return {"id": rescue_id, "status": "dismissed"}


def complete_rescue_for_activity(cursor, *, user_id, activity_id, habit_id, local_date):
    """Complete an accepted rescue only after its real micro-target is reached."""
    if habit_id is None:
        return None
    cursor.execute(
        """
        SELECT id, protected_date, reward_xp, plan_data, title
        FROM public.streak_rescue_challenges
        WHERE user_id = %s
          AND target_habit_id = %s
          AND trigger_date = %s
          AND status = 'accepted'
          AND expires_at > NOW()
        ORDER BY created_at DESC
        LIMIT 1
        FOR UPDATE
        """,
        [user_id, habit_id, local_date],
    )
    rescue = cursor.fetchone()
    if not rescue:
        return None

    rescue_id, protected_date, reward_xp, plan_data, title = rescue
    plan_data = plan_data or {}
    tracking_mode = plan_data.get("tracking_mode")

    cursor.execute(
        """
        SELECT
            COUNT(*)::INTEGER,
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
        [user_id, habit_id, local_date],
    )
    completed_count, duration_sum, quantity_sum, recorded_unit = cursor.fetchone()

    target_reached = False
    if tracking_mode == "duration":
        required = int(plan_data.get("required_duration_seconds") or 0)
        target_reached = required > 0 and int(duration_sum or 0) >= required
    elif tracking_mode in ("count", "quantity"):
        required = Decimal(str(plan_data.get("required_quantity") or 0))
        unit = plan_data.get("unit")
        target_reached = (
            required > 0
            and recorded_unit == unit
            and Decimal(str(quantity_sum or 0)) >= required
        )
    elif tracking_mode == "boolean":
        required = int(plan_data.get("required_completed_records") or 1)
        target_reached = int(completed_count or 0) >= required

    if not target_reached:
        return None

    cursor.execute(
        """
        UPDATE public.streak_rescue_challenges
        SET status = 'completed',
            completed_activity_record_id = %s,
            completed_at = NOW()
        WHERE id = %s AND status = 'accepted'
        RETURNING completed_at
        """,
        [activity_id, rescue_id],
    )
    completed_row = cursor.fetchone()
    if not completed_row:
        return None

    metadata = json.dumps(
        {
            "rescue_id": str(rescue_id),
            "protected_date": protected_date.isoformat() if protected_date else None,
            "activity_record_id": str(activity_id),
            "algorithm_version": plan_data.get("algorithm_version", "adaptive_micro_mission_v1"),
        },
        ensure_ascii=False,
    )
    awarded_xp = 0
    if int(reward_xp) > 0:
        cursor.execute(
            """
            INSERT INTO public.xp_transactions (
                user_id, amount, transaction_type, source_id, source_date,
                description, metadata, created_by, rule_code, status,
                streak_rescue_challenge_id
            )
            VALUES (
                %s, %s, 'streak_rescue_reward', %s, %s,
                %s, %s::jsonb, NULL, %s, 'awarded', %s
            )
            ON CONFLICT (user_id, streak_rescue_challenge_id)
                WHERE transaction_type = 'streak_rescue_reward'
            DO NOTHING
            RETURNING amount
            """,
            [
                user_id, int(reward_xp), rescue_id, protected_date,
                "پاداش احیای زنجیره استمرار", metadata,
                RESCUE_RULE_CODE, rescue_id,
            ],
        )
        reward_row = cursor.fetchone()
        awarded_xp = int(reward_row[0]) if reward_row else 0

    # The temporary one-day habit should move to completed after its mission.
    cursor.execute(
        "UPDATE public.habits SET status = 'completed', updated_at = NOW() WHERE id = %s AND user_id = %s",
        [habit_id, user_id],
    )

    cursor.execute(
        """
        INSERT INTO public.notifications (user_id, type, title, body, payload)
        VALUES (%s, 'streak_rescue_completed', %s, %s, %s::jsonb)
        """,
        [
            user_id,
            "استریک با موفقیت احیا شد",
            (
                f"مأموریت «{title}» انجام شد و {awarded_xp} XP دریافت کردی."
                if awarded_xp > 0
                else f"مأموریت «{title}» انجام شد و استمرار امروزت حفظ شد."
            ),
            json.dumps({"rescue_id": str(rescue_id), "reward_xp": awarded_xp}, ensure_ascii=False),
        ],
    )

    return {
        "id": str(rescue_id),
        "status": "completed",
        "protected_date": protected_date.isoformat() if protected_date else None,
        "reward_xp": awarded_xp,
    }
