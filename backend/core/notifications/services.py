import json
import math
from uuid import UUID

from django.db import connection, transaction


DEFAULT_PAGE_SIZE = 20
MAX_PAGE_SIZE = 50


def _parse_uuid(value, field_name="id"):
    try:
        return str(UUID(str(value)))
    except (ValueError, TypeError, AttributeError):
        raise ValueError(f"{field_name} باید یک UUID معتبر باشد.")


def _parse_pagination(page=1, page_size=DEFAULT_PAGE_SIZE):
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


def _decode_payload(value):
    if isinstance(value, dict):
        return value
    if value is None:
        return {}
    if isinstance(value, str):
        try:
            decoded = json.loads(value)
            return decoded if isinstance(decoded, dict) else {}
        except (TypeError, ValueError):
            return {}
    return {}


def _serialize_notification(row):
    (
        notification_id,
        notification_type,
        title,
        body,
        payload,
        read_at,
        created_at,
    ) = row

    return {
        "id": str(notification_id),
        "type": notification_type,
        "title": title,
        "body": body,
        "payload": _decode_payload(payload),
        "is_read": read_at is not None,
        "read_at": read_at.isoformat() if read_at else None,
        "created_at": created_at.isoformat() if created_at else None,
    }


def get_unread_notification_count(user_id):
    user_id = _parse_uuid(user_id, "user_id")

    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT COUNT(*)
            FROM public.notifications
            WHERE user_id = %s
              AND read_at IS NULL
            """,
            [user_id],
        )
        row = cursor.fetchone()

    return {"unread_count": int(row[0] or 0)}


def get_notifications(
    user_id,
    page=1,
    page_size=DEFAULT_PAGE_SIZE,
    unread_only=False,
):
    user_id = _parse_uuid(user_id, "user_id")
    page, page_size, offset = _parse_pagination(page, page_size)

    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT COUNT(*)
            FROM public.notifications
            WHERE user_id = %s
              AND (%s = FALSE OR read_at IS NULL)
            """,
            [user_id, bool(unread_only)],
        )
        total_count = int(cursor.fetchone()[0] or 0)

        cursor.execute(
            """
            SELECT
                id,
                type,
                title,
                body,
                payload,
                read_at,
                created_at
            FROM public.notifications
            WHERE user_id = %s
              AND (%s = FALSE OR read_at IS NULL)
            ORDER BY created_at DESC, id DESC
            LIMIT %s OFFSET %s
            """,
            [user_id, bool(unread_only), page_size, offset],
        )
        rows = cursor.fetchall()

        cursor.execute(
            """
            SELECT COUNT(*)
            FROM public.notifications
            WHERE user_id = %s
              AND read_at IS NULL
            """,
            [user_id],
        )
        unread_count = int(cursor.fetchone()[0] or 0)

    total_pages = math.ceil(total_count / page_size) if total_count else 0

    return {
        "count": total_count,
        "page": page,
        "page_size": page_size,
        "total_pages": total_pages,
        "next_page": page + 1 if page < total_pages else None,
        "previous_page": page - 1 if page > 1 and total_pages else None,
        "unread_count": unread_count,
        "notifications": [_serialize_notification(row) for row in rows],
    }


@transaction.atomic
def mark_notification_as_read(user_id, notification_id):
    user_id = _parse_uuid(user_id, "user_id")
    notification_id = _parse_uuid(notification_id, "notification_id")

    with connection.cursor() as cursor:
        cursor.execute(
            """
            UPDATE public.notifications
            SET read_at = COALESCE(read_at, CURRENT_TIMESTAMP)
            WHERE id = %s
              AND user_id = %s
            RETURNING
                id,
                type,
                title,
                body,
                payload,
                read_at,
                created_at
            """,
            [notification_id, user_id],
        )
        row = cursor.fetchone()

    if row is None:
        raise LookupError("اعلان موردنظر پیدا نشد.")

    return _serialize_notification(row)


@transaction.atomic
def mark_all_notifications_as_read(user_id):
    user_id = _parse_uuid(user_id, "user_id")

    with connection.cursor() as cursor:
        cursor.execute(
            """
            UPDATE public.notifications
            SET read_at = CURRENT_TIMESTAMP
            WHERE user_id = %s
              AND read_at IS NULL
            """,
            [user_id],
        )
        updated_count = cursor.rowcount

    return {"updated_count": int(updated_count)}
