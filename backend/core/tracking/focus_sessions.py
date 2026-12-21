from datetime import date
from uuid import UUID
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from django.db import connection, transaction
from django.utils import timezone

from gamification.rewards import register_completed_activity_rewards


FOCUS_SUBJECTS = {
    "study": "مطالعه و درس",
    "code": "برنامه‌نویسی و کد",
    "reading": "مطالعه آزاد کتاب",
    "language": "یادگیری زبان",
    "writing": "نوشتن و تفکر خلاق",
}

MIN_TARGET_SECONDS = 60
MAX_TARGET_SECONDS = 3 * 60 * 60


class ActiveFocusSessionError(Exception):
    """Raised when the user already owns an unfinished focus session."""


def _parse_uuid(value, field_name):
    try:
        return UUID(str(value))
    except (ValueError, TypeError, AttributeError):
        raise ValueError(f"{field_name} باید یک UUID معتبر باشد.")


def _get_user_today(user_id):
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


def _parse_date(value, fallback_date):
    if value in (None, ""):
        return fallback_date

    try:
        return date.fromisoformat(str(value))
    except (TypeError, ValueError):
        raise ValueError("تاریخ باید با فرمت YYYY-MM-DD ارسال شود.")


def _parse_positive_integer(value, field_name, minimum, maximum):
    if isinstance(value, bool):
        raise ValueError(f"{field_name} باید عدد صحیح باشد.")

    try:
        parsed = int(value)
    except (TypeError, ValueError):
        raise ValueError(f"{field_name} باید عدد صحیح باشد.")

    if str(value).strip() != str(parsed):
        raise ValueError(f"{field_name} باید عدد صحیح باشد.")

    if parsed < minimum or parsed > maximum:
        raise ValueError(
            f"{field_name} باید بین {minimum} و {maximum} باشد."
        )

    return parsed


def _get_database_now(cursor):
    cursor.execute("SELECT NOW()")
    return cursor.fetchone()[0]


def _get_activity_type(cursor, activity_type_id):
    cursor.execute(
        """
        SELECT id, name, tracking_mode
        FROM public.activity_types
        WHERE id = %s
          AND is_active = TRUE
        """,
        [activity_type_id],
    )
    row = cursor.fetchone()

    if row is None:
        raise ValueError("نوع فعالیت انتخاب‌شده وجود ندارد یا غیرفعال است.")

    if row[2] != "duration":
        raise ValueError("تایمر تمرکز فقط برای فعالیت‌های زمان‌محور قابل استفاده است.")

    return {
        "id": row[0],
        "name": row[1],
        "tracking_mode": row[2],
    }


def _get_session(cursor, user_id, session_id, for_update=False):
    query = """
        SELECT
            ar.id,
            ar.user_id,
            ar.activity_type_id,
            at.name AS activity_type_name,
            ar.title,
            ar.start_at,
            ar.end_at,
            ar.duration_seconds,
            ar.status,
            ar.local_date,
            ar.timer_target_seconds,
            ar.timer_subject,
            ar.created_at
        FROM public.activity_records AS ar
        INNER JOIN public.activity_types AS at
            ON at.id = ar.activity_type_id
        WHERE ar.id = %s
          AND ar.user_id = %s
          AND ar.source = 'timer'
    """

    if for_update:
        query += " FOR UPDATE OF ar"

    cursor.execute(query, [session_id, user_id])
    row = cursor.fetchone()

    if row is None:
        raise PermissionError("سشن تمرکز یافت نشد.")

    return row


def _get_break_state(cursor, session_id):
    cursor.execute(
        """
        SELECT
            COALESCE(
                SUM(duration_seconds) FILTER (WHERE end_at IS NOT NULL),
                0
            ) AS completed_break_seconds,
            MIN(start_at) FILTER (WHERE end_at IS NULL) AS open_break_start,
            COUNT(*) FILTER (WHERE end_at IS NULL) AS open_break_count
        FROM public.activity_breaks
        WHERE activity_record_id = %s
        """,
        [session_id],
    )
    row = cursor.fetchone()

    return {
        "completed_break_seconds": int(row[0] or 0),
        "open_break_start": row[1],
        "open_break_count": int(row[2] or 0),
    }


def _calculate_elapsed_seconds(cursor, session_row, now):
    session_id = session_row[0]
    start_at = session_row[5]

    if start_at is None:
        raise ValueError("زمان شروع سشن ثبت نشده است.")

    break_state = _get_break_state(cursor, session_id)
    effective_end = break_state["open_break_start"] or now

    wall_seconds = max(0, int((effective_end - start_at).total_seconds()))
    elapsed_seconds = max(
        0,
        wall_seconds - break_state["completed_break_seconds"],
    )

    return elapsed_seconds, break_state


def _serialize_session(cursor, session_row, now=None):
    session_id = session_row[0]
    status = session_row[8]
    target_seconds = session_row[10]

    if status == "in_progress":
        now = now or _get_database_now(cursor)
        elapsed_seconds, break_state = _calculate_elapsed_seconds(
            cursor,
            session_row,
            now,
        )
        is_paused = break_state["open_break_count"] > 0
    else:
        elapsed_seconds = int(session_row[7] or 0)
        is_paused = False

    target_seconds = int(target_seconds) if target_seconds is not None else None
    remaining_seconds = (
        max(0, target_seconds - elapsed_seconds)
        if target_seconds is not None and status == "in_progress"
        else 0 if status == "completed" else None
    )

    subject_id = session_row[11]

    return {
        "id": str(session_id),
        "activity_type_id": str(session_row[2]),
        "activity_type_name": session_row[3],
        "title": session_row[4],
        "subject_id": subject_id,
        "subject_label": FOCUS_SUBJECTS.get(subject_id, "جلسه تمرکز"),
        "target_duration_seconds": target_seconds,
        "duration_seconds": elapsed_seconds,
        "elapsed_seconds": elapsed_seconds,
        "remaining_seconds": remaining_seconds,
        "start_at": session_row[5].isoformat() if session_row[5] else None,
        "end_at": session_row[6].isoformat() if session_row[6] else None,
        "local_date": session_row[9].isoformat() if session_row[9] else None,
        "status": status,
        "is_paused": is_paused,
        "created_at": session_row[12].isoformat() if session_row[12] else None,
    }


def _lock_user(cursor, user_id):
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
        raise PermissionError("حساب کاربری یافت نشد.")


def _ensure_in_progress(session_row):
    if session_row[8] != "in_progress":
        if session_row[8] == "completed":
            raise ValueError("این سشن قبلاً تکمیل شده است.")
        raise ValueError("این سشن فعال نیست و امکان تغییر آن وجود ندارد.")


def _close_open_break(cursor, session_id, now):
    break_state = _get_break_state(cursor, session_id)

    if break_state["open_break_count"] > 1:
        raise ValueError("وضعیت مکث‌های این سشن نامعتبر است.")

    if break_state["open_break_count"] == 1:
        cursor.execute(
            """
            UPDATE public.activity_breaks
            SET end_at = %s
            WHERE activity_record_id = %s
              AND end_at IS NULL
            RETURNING id
            """,
            [now, session_id],
        )
        if cursor.fetchone() is None:
            raise ValueError("مکث فعال سشن پیدا نشد.")


def get_focus_sessions(user_id, *, date_value=None, page=1, page_size=20):
    user_id = _parse_uuid(user_id, "user_id")
    page = _parse_positive_integer(page, "page", 1, 1000000)
    page_size = _parse_positive_integer(page_size, "page_size", 1, 100)

    today = _get_user_today(user_id)
    requested_date = _parse_date(date_value, today)
    offset = (page - 1) * page_size

    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT id
            FROM public.activity_records
            WHERE user_id = %s
              AND source = 'timer'
              AND status = 'in_progress'
            ORDER BY start_at DESC
            LIMIT 1
            """,
            [user_id],
        )
        active_id_row = cursor.fetchone()

        active_session = None
        if active_id_row:
            active_row = _get_session(
                cursor,
                user_id,
                active_id_row[0],
            )
            active_session = _serialize_session(cursor, active_row)

        cursor.execute(
            """
            SELECT COUNT(*), COALESCE(SUM(duration_seconds), 0)
            FROM public.activity_records
            WHERE user_id = %s
              AND source = 'timer'
              AND status = 'completed'
              AND local_date = %s
            """,
            [user_id, requested_date],
        )
        total_count, total_seconds = cursor.fetchone()

        cursor.execute(
            """
            SELECT id
            FROM public.activity_records
            WHERE user_id = %s
              AND source = 'timer'
              AND status = 'completed'
              AND local_date = %s
            ORDER BY end_at DESC NULLS LAST, created_at DESC
            LIMIT %s OFFSET %s
            """,
            [user_id, requested_date, page_size, offset],
        )
        session_ids = [row[0] for row in cursor.fetchall()]

        sessions = []
        for session_id in session_ids:
            session_row = _get_session(cursor, user_id, session_id)
            sessions.append(_serialize_session(cursor, session_row))

    return {
        "date": requested_date.isoformat(),
        "active_session": active_session,
        "sessions": sessions,
        "count": len(sessions),
        "total_count": int(total_count or 0),
        "page": page,
        "page_size": page_size,
        "total_pages": (
            (int(total_count) + page_size - 1) // page_size
            if total_count
            else 0
        ),
        "summary": {
            "total_focus_seconds": int(total_seconds or 0),
            "completed_sessions": int(total_count or 0),
        },
    }


@transaction.atomic
def start_focus_session(user_id, data):
    user_id = _parse_uuid(user_id, "user_id")

    if not isinstance(data, dict):
        raise ValueError("اطلاعات سشن تمرکز معتبر نیست.")

    activity_type_id = _parse_uuid(
        data.get("activity_type_id"),
        "activity_type_id",
    )
    target_seconds = _parse_positive_integer(
        data.get("target_duration_seconds"),
        "مدت برنامه‌ریزی‌شده سشن (ثانیه)",
        MIN_TARGET_SECONDS,
        MAX_TARGET_SECONDS,
    )

    subject_id = str(data.get("subject_id") or "study").strip()
    if subject_id not in FOCUS_SUBJECTS:
        raise ValueError("موضوع انتخاب‌شده برای سشن تمرکز معتبر نیست.")

    with connection.cursor() as cursor:
        _lock_user(cursor, user_id)

        cursor.execute(
            """
            SELECT id
            FROM public.activity_records
            WHERE user_id = %s
              AND source = 'timer'
              AND status = 'in_progress'
            ORDER BY start_at DESC
            LIMIT 1
            FOR UPDATE
            """,
            [user_id],
        )
        if cursor.fetchone():
            raise ActiveFocusSessionError(
                "یک سشن تمرکز ناتمام دارید؛ ابتدا آن را ادامه دهید یا لغو کنید."
            )

        activity_type = _get_activity_type(cursor, activity_type_id)
        now = _get_database_now(cursor)
        local_date = _get_user_today(user_id)
        title = f"جلسه تمرکز: {FOCUS_SUBJECTS[subject_id]}"

        cursor.execute(
            """
            INSERT INTO public.activity_records (
                user_id,
                habit_id,
                activity_type_id,
                title,
                start_at,
                end_at,
                duration_seconds,
                quantity,
                unit,
                outcome,
                source,
                status,
                verification_status,
                note,
                local_date,
                verified_at,
                timer_target_seconds,
                timer_subject
            )
            VALUES (
                %s, NULL, %s, %s,
                %s, NULL, 0,
                NULL, NULL, 'neutral',
                'timer', 'in_progress', 'approved',
                NULL, %s, %s, %s, %s
            )
            RETURNING id
            """,
            [
                user_id,
                activity_type_id,
                title,
                now,
                local_date,
                now,
                target_seconds,
                subject_id,
            ],
        )
        session_id = cursor.fetchone()[0]
        session_row = _get_session(
            cursor,
            user_id,
            session_id,
        )
        session = _serialize_session(cursor, session_row, now=now)

    return {
        "session": session,
        "activity_type": activity_type,
    }


@transaction.atomic
def pause_focus_session(user_id, session_id):
    user_id = _parse_uuid(user_id, "user_id")
    session_id = _parse_uuid(session_id, "session_id")

    with connection.cursor() as cursor:
        # Keep a consistent lock order (user first, then activity) across
        # start/pause/resume/complete/cancel to avoid cross-request deadlocks.
        _lock_user(cursor, user_id)
        session_row = _get_session(
            cursor,
            user_id,
            session_id,
            for_update=True,
        )
        _ensure_in_progress(session_row)

        break_state = _get_break_state(cursor, session_id)
        if break_state["open_break_count"]:
            raise ValueError("این سشن هم‌اکنون در حالت مکث است.")

        now = _get_database_now(cursor)
        elapsed_seconds, _ = _calculate_elapsed_seconds(
            cursor,
            session_row,
            now,
        )

        cursor.execute(
            """
            INSERT INTO public.activity_breaks (
                activity_record_id,
                start_at,
                end_at,
                duration_seconds
            )
            VALUES (%s, %s, NULL, NULL)
            RETURNING id
            """,
            [session_id, now],
        )
        break_id = cursor.fetchone()[0]

        cursor.execute(
            """
            UPDATE public.activity_records
            SET duration_seconds = %s
            WHERE id = %s
            """,
            [elapsed_seconds, session_id],
        )

        updated_row = _get_session(cursor, user_id, session_id)
        session = _serialize_session(cursor, updated_row, now=now)

    return {
        "session": session,
        "break_id": str(break_id),
    }


@transaction.atomic
def resume_focus_session(user_id, session_id):
    user_id = _parse_uuid(user_id, "user_id")
    session_id = _parse_uuid(session_id, "session_id")

    with connection.cursor() as cursor:
        # Keep a consistent lock order (user first, then activity) across
        # start/pause/resume/complete/cancel to avoid cross-request deadlocks.
        _lock_user(cursor, user_id)
        session_row = _get_session(
            cursor,
            user_id,
            session_id,
            for_update=True,
        )
        _ensure_in_progress(session_row)

        break_state = _get_break_state(cursor, session_id)
        if break_state["open_break_count"] == 0:
            raise ValueError("این سشن در حالت مکث نیست.")
        if break_state["open_break_count"] > 1:
            raise ValueError("وضعیت مکث‌های این سشن نامعتبر است.")

        now = _get_database_now(cursor)
        cursor.execute(
            """
            UPDATE public.activity_breaks
            SET end_at = %s
            WHERE activity_record_id = %s
              AND end_at IS NULL
            RETURNING id
            """,
            [now, session_id],
        )
        if cursor.fetchone() is None:
            raise ValueError("مکث فعال سشن پیدا نشد.")

        updated_row = _get_session(cursor, user_id, session_id)
        session = _serialize_session(cursor, updated_row, now=now)

    return {"session": session}


@transaction.atomic
def complete_focus_session(user_id, session_id):
    user_id = _parse_uuid(user_id, "user_id")
    session_id = _parse_uuid(session_id, "session_id")

    with connection.cursor() as cursor:
        # Keep a consistent lock order (user first, then activity) across
        # start/pause/resume/complete/cancel to avoid cross-request deadlocks.
        _lock_user(cursor, user_id)
        session_row = _get_session(
            cursor,
            user_id,
            session_id,
            for_update=True,
        )

        if session_row[8] == "completed":
            return {
                "session": _serialize_session(cursor, session_row),
                "already_completed": True,
                "rewards": None,
            }

        _ensure_in_progress(session_row)

        now = _get_database_now(cursor)
        _close_open_break(cursor, session_id, now)

        elapsed_seconds, _ = _calculate_elapsed_seconds(
            cursor,
            session_row,
            now,
        )
        target_seconds = int(session_row[10] or 0)

        # Allow a one-second timer/browser scheduling difference, but never
        # trust a client-provided elapsed duration.
        if elapsed_seconds + 1 < target_seconds:
            remaining = max(0, target_seconds - elapsed_seconds)
            raise ValueError(
                f"هنوز زمان سشن کامل نشده است؛ {remaining} ثانیه باقی مانده."
            )

        elapsed_seconds = max(elapsed_seconds, target_seconds)
        local_date = _get_user_today(user_id)

        cursor.execute(
            """
            UPDATE public.activity_records
            SET
                end_at = %s,
                duration_seconds = %s,
                outcome = 'success',
                status = 'completed',
                verification_status = 'approved',
                verified_at = COALESCE(verified_at, %s),
                local_date = %s
            WHERE id = %s
            """,
            [now, elapsed_seconds, now, local_date, session_id],
        )

        rewards = register_completed_activity_rewards(
            user_id=user_id,
            activity_id=session_id,
            activity_title=session_row[4],
            local_date=local_date,
            activity_created_at=now,
            habit_id=None,
            habit_title=None,
        )

        completed_row = _get_session(cursor, user_id, session_id)
        session = _serialize_session(cursor, completed_row, now=now)

    return {
        "session": session,
        "already_completed": False,
        "rewards": rewards,
    }


@transaction.atomic
def cancel_focus_session(user_id, session_id):
    user_id = _parse_uuid(user_id, "user_id")
    session_id = _parse_uuid(session_id, "session_id")

    with connection.cursor() as cursor:
        # Keep a consistent lock order (user first, then activity) across
        # start/pause/resume/complete/cancel to avoid cross-request deadlocks.
        _lock_user(cursor, user_id)
        session_row = _get_session(
            cursor,
            user_id,
            session_id,
            for_update=True,
        )

        if session_row[8] == "cancelled":
            return {
                "session": _serialize_session(cursor, session_row),
                "already_cancelled": True,
            }

        _ensure_in_progress(session_row)

        now = _get_database_now(cursor)
        _close_open_break(cursor, session_id, now)
        elapsed_seconds, _ = _calculate_elapsed_seconds(
            cursor,
            session_row,
            now,
        )

        cursor.execute(
            """
            UPDATE public.activity_records
            SET
                end_at = %s,
                duration_seconds = %s,
                status = 'cancelled'
            WHERE id = %s
            """,
            [now, elapsed_seconds, session_id],
        )

        cancelled_row = _get_session(cursor, user_id, session_id)
        session = _serialize_session(cursor, cancelled_row, now=now)

    return {
        "session": session,
        "already_cancelled": False,
    }
