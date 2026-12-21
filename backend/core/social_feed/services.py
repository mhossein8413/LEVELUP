"""Raw-SQL services for the LEVEL UP social feed.

Posts, comments and reactions are stored in PostgreSQL. Visibility is checked
for every feed/detail/comment/reaction operation; the API never trusts the
frontend's selected audience.
"""

import json
import math
from uuid import UUID

from django.db import connection, transaction


DEFAULT_PAGE_SIZE = 20
MAX_PAGE_SIZE = 50
MAX_POST_LENGTH = 1000
MAX_COMMENT_LENGTH = 500
ALLOWED_VISIBILITIES = {"public", "friends", "private", "group"}
ALLOWED_CONTEXT_TAGS = {"goal", "challenge", "focus"}
ALLOWED_REACTIONS = {"cheer", "inspiring", "fire"}
ALLOWED_FEED_FILTERS = {"all", "groups", "achievements", "challenges"}


def _parse_uuid(value, field_name="شناسه"):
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


def _clean_body(value, field_name, max_length, *, required=True):
    body = "" if value is None else str(value).strip()
    if required and not body:
        raise ValueError(f"{field_name} نمی‌تواند خالی باشد.")
    if len(body) > max_length:
        raise ValueError(f"{field_name} نباید بیشتر از {max_length} کاراکتر باشد.")
    return body


def _parse_context_tags(value):
    if value is None:
        return []
    if not isinstance(value, (list, tuple)):
        raise ValueError("context_tags باید آرایه‌ای از برچسب‌ها باشد.")

    cleaned = []
    for tag in value:
        tag = str(tag).strip().lower()
        if tag not in ALLOWED_CONTEXT_TAGS:
            raise ValueError("یکی از برچسب‌های زمینه فعالیت معتبر نیست.")
        if tag not in cleaned:
            cleaned.append(tag)
    return cleaned


def _parse_visibility(value, *, default="friends"):
    visibility = str(value or default).strip().lower()
    if visibility not in ALLOWED_VISIBILITIES:
        raise ValueError("سطح دسترسی پست معتبر نیست.")
    return visibility


def _parse_json_object(value):
    if isinstance(value, dict):
        return value
    if isinstance(value, str):
        try:
            parsed = json.loads(value)
            return parsed if isinstance(parsed, dict) else {}
        except (TypeError, ValueError):
            return {}
    return {}


def _iso(value):
    return value.isoformat() if value else None


def _pagination_payload(total_count, page, page_size, items_key, items):
    total_pages = math.ceil(total_count / page_size) if total_count else 0
    return {
        "count": total_count,
        "page": page,
        "page_size": page_size,
        "total_pages": total_pages,
        "next_page": page + 1 if page < total_pages else None,
        "previous_page": page - 1 if page > 1 and total_pages else None,
        items_key: items,
    }


def _insert_notification(cursor, user_id, notification_type, title, body, payload):
    cursor.execute(
        """
        INSERT INTO public.notifications (user_id, type, title, body, payload)
        VALUES (%s, %s, %s, %s, %s::jsonb)
        """,
        [user_id, notification_type, title, body, json.dumps(payload, ensure_ascii=False)],
    )


# The author always sees their own posts. Other users see public posts, accepted
# friends-only posts, or group posts only while both users are active members.
_POST_ACCESS_SQL = """
    (
        p.author_id = %s
        OR p.visibility = 'public'
        OR (
            p.visibility = 'friends'
            AND EXISTS (
                SELECT 1
                FROM public.friendships f
                WHERE f.status = 'accepted'
                  AND f.user_low_id = LEAST(p.author_id, %s::uuid)
                  AND f.user_high_id = GREATEST(p.author_id, %s::uuid)
            )
        )
        OR (
            p.visibility = 'group'
            AND EXISTS (
                SELECT 1
                FROM public.community_group_memberships viewer_membership
                INNER JOIN public.community_groups access_group
                    ON access_group.id = viewer_membership.group_id
                   AND access_group.is_active = TRUE
                INNER JOIN public.community_group_memberships author_membership
                    ON author_membership.group_id = viewer_membership.group_id
                   AND author_membership.user_id = p.author_id
                   AND author_membership.status = 'active'
                WHERE viewer_membership.group_id = p.group_id
                  AND viewer_membership.user_id = %s
                  AND viewer_membership.status = 'active'
            )
        )
    )
"""


def _access_params(user_id):
    return [user_id, user_id, user_id, user_id]


_POST_SELECT_SQL = """
    SELECT
        p.id,
        p.author_id,
        u.username,
        COALESCE(
            NULLIF(BTRIM(up.display_name), ''),
            NULLIF(BTRIM(CONCAT_WS(' ', u.first_name, u.last_name)), ''),
            u.username
        ) AS display_name,
        up.avatar_url,
        p.content,
        p.post_type,
        p.visibility,
        p.group_id,
        g.name AS group_name,
        p.context_tags,
        p.created_at,
        p.updated_at,
        p.edited_at,
        (
            SELECT COUNT(*)::INTEGER
            FROM public.social_post_comments c
            WHERE c.post_id = p.id AND c.deleted_at IS NULL
        ) AS comments_count,
        (
            SELECT COUNT(*)::INTEGER
            FROM public.social_post_reactions r
            WHERE r.post_id = p.id
        ) AS reactions_count,
        COALESCE((
            SELECT jsonb_object_agg(reaction_summary.reaction_type, reaction_summary.total)
            FROM (
                SELECT reaction_type, COUNT(*)::INTEGER AS total
                FROM public.social_post_reactions
                WHERE post_id = p.id
                GROUP BY reaction_type
            ) reaction_summary
        ), '{}'::jsonb) AS reaction_counts,
        (
            SELECT r.reaction_type
            FROM public.social_post_reactions r
            WHERE r.post_id = p.id AND r.user_id = %s
            LIMIT 1
        ) AS my_reaction
    FROM public.social_posts p
    INNER JOIN public.users u
        ON u.id = p.author_id AND u.is_active = TRUE
    LEFT JOIN public.user_profiles up
        ON up.user_id = u.id
    LEFT JOIN public.community_groups g
        ON g.id = p.group_id
"""


def _serialize_post(row, viewer_id):
    reaction_counts = _parse_json_object(row[16])
    reaction_counts = {
        "cheer": int(reaction_counts.get("cheer", 0) or 0),
        "inspiring": int(reaction_counts.get("inspiring", 0) or 0),
        "fire": int(reaction_counts.get("fire", 0) or 0),
    }
    context_tags = list(row[10] or [])
    return {
        "id": str(row[0]),
        "author": {
            "id": str(row[1]),
            "username": row[2],
            "display_name": row[3] or row[2],
            "avatar_url": row[4],
        },
        "content": row[5],
        "post_type": row[6],
        "visibility": row[7],
        "group": ({"id": str(row[8]), "name": row[9]} if row[8] else None),
        "context_tags": context_tags,
        "created_at": _iso(row[11]),
        "updated_at": _iso(row[12]),
        "edited_at": _iso(row[13]),
        "comments_count": int(row[14] or 0),
        "reactions_count": int(row[15] or 0),
        "reaction_counts": reaction_counts,
        "my_reaction": row[17],
        "is_mine": str(row[1]) == str(viewer_id),
    }


def _fetch_post(cursor, post_id, viewer_id, *, lock=False):
    cursor.execute(
        _POST_SELECT_SQL
        + " WHERE p.id = %s AND p.deleted_at IS NULL",
        [viewer_id, post_id],
    )
    row = cursor.fetchone()
    if row is None:
        raise LookupError("پست موردنظر پیدا نشد.")
    return _serialize_post(row, viewer_id)


def _ensure_post_access(cursor, user_id, post_id):
    cursor.execute(
        """
        SELECT p.author_id, p.visibility, p.group_id
        FROM public.social_posts p
        WHERE p.id = %s
          AND p.deleted_at IS NULL
          AND """ + _POST_ACCESS_SQL,
        [post_id, *_access_params(user_id)],
    )
    row = cursor.fetchone()
    if row is None:
        raise LookupError("پست پیدا نشد یا اجازه مشاهده آن را ندارید.")
    return row


def _ensure_active_group_member(cursor, user_id, group_id):
    cursor.execute(
        """
        SELECT 1
        FROM public.community_group_memberships gm
        INNER JOIN public.community_groups g
            ON g.id = gm.group_id AND g.is_active = TRUE
        WHERE gm.group_id = %s AND gm.user_id = %s AND gm.status = 'active'
        """,
        [group_id, user_id],
    )
    if cursor.fetchone() is None:
        raise PermissionError("برای انتشار پست در این گروه باید عضو فعال آن باشید.")


@transaction.atomic
def create_post(user_id, data):
    user_id = _parse_uuid(user_id, "user_id")
    if not isinstance(data, dict):
        raise ValueError("بدنه درخواست معتبر نیست.")

    content = _clean_body(data.get("content"), "متن پست", MAX_POST_LENGTH)
    visibility = _parse_visibility(data.get("visibility"), default="friends")
    context_tags = _parse_context_tags(data.get("context_tags", []))
    group_id = data.get("group_id")

    if visibility == "group":
        if not group_id:
            raise ValueError("برای انتشار گروهی، group_id الزامی است.")
        group_id = _parse_uuid(group_id, "group_id")
    else:
        if group_id:
            raise ValueError("group_id فقط برای پست‌های با visibility=group قابل استفاده است.")
        group_id = None

    with connection.cursor() as cursor:
        if group_id:
            _ensure_active_group_member(cursor, user_id, group_id)

        cursor.execute(
            """
            INSERT INTO public.social_posts (
                author_id, content, post_type, visibility, group_id, context_tags
            )
            VALUES (%s, %s, 'progress', %s, %s, %s::text[])
            RETURNING id
            """,
            [user_id, content, visibility, group_id, context_tags],
        )
        post_id = cursor.fetchone()[0]
        post = _fetch_post(cursor, post_id, user_id)

    return post


@transaction.atomic
def update_post(user_id, post_id, data):
    user_id = _parse_uuid(user_id, "user_id")
    post_id = _parse_uuid(post_id, "post_id")
    if not isinstance(data, dict) or not data:
        raise ValueError("حداقل یک فیلد برای ویرایش ارسال کنید.")

    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT content, visibility, group_id, context_tags
            FROM public.social_posts
            WHERE id = %s AND author_id = %s AND deleted_at IS NULL
            FOR UPDATE
            """,
            [post_id, user_id],
        )
        existing = cursor.fetchone()
        if existing is None:
            raise LookupError("پست پیدا نشد یا اجازه ویرایش آن را ندارید.")

        content = existing[0]
        if "content" in data:
            content = _clean_body(data.get("content"), "متن پست", MAX_POST_LENGTH)

        visibility = existing[1]
        if "visibility" in data:
            visibility = _parse_visibility(data.get("visibility"))

        group_id = str(existing[2]) if existing[2] else None
        if "group_id" in data:
            group_id = data.get("group_id")
            group_id = _parse_uuid(group_id, "group_id") if group_id else None

        context_tags = list(existing[3] or [])
        if "context_tags" in data:
            context_tags = _parse_context_tags(data.get("context_tags"))

        if visibility == "group":
            if not group_id:
                raise ValueError("برای انتشار گروهی، group_id الزامی است.")
            _ensure_active_group_member(cursor, user_id, group_id)
        else:
            if group_id:
                # Leaving group visibility also clears the former group link.
                group_id = None

        cursor.execute(
            """
            UPDATE public.social_posts
            SET content = %s,
                visibility = %s,
                group_id = %s,
                context_tags = %s::text[],
                updated_at = CURRENT_TIMESTAMP,
                edited_at = CURRENT_TIMESTAMP
            WHERE id = %s AND author_id = %s
            RETURNING id
            """,
            [content, visibility, group_id, context_tags, post_id, user_id],
        )
        if cursor.fetchone() is None:
            raise LookupError("پست موردنظر پیدا نشد.")
        return _fetch_post(cursor, post_id, user_id)


@transaction.atomic
def delete_post(user_id, post_id):
    user_id = _parse_uuid(user_id, "user_id")
    post_id = _parse_uuid(post_id, "post_id")
    with connection.cursor() as cursor:
        cursor.execute(
            """
            UPDATE public.social_posts
            SET deleted_at = CURRENT_TIMESTAMP,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = %s AND author_id = %s AND deleted_at IS NULL
            RETURNING id
            """,
            [post_id, user_id],
        )
        row = cursor.fetchone()
    if row is None:
        raise LookupError("پست پیدا نشد یا اجازه حذف آن را ندارید.")
    return {"id": str(row[0]), "is_deleted": True}


@transaction.atomic
def get_feed(user_id, *, feed_filter="all", page=1, page_size=DEFAULT_PAGE_SIZE):
    user_id = _parse_uuid(user_id, "user_id")
    feed_filter = str(feed_filter or "all").strip().lower()
    if feed_filter not in ALLOWED_FEED_FILTERS:
        raise ValueError("فیلتر جریان اجتماعی معتبر نیست.")
    page, page_size, offset = _parse_pagination(page, page_size)

    filter_sql = ""
    if feed_filter == "groups":
        filter_sql = " AND p.visibility = 'group' "
    elif feed_filter == "achievements":
        filter_sql = " AND p.post_type = 'achievement' "
    elif feed_filter == "challenges":
        filter_sql = " AND p.context_tags @> ARRAY['challenge']::text[] "

    where_sql = (
        "p.deleted_at IS NULL "
        "AND EXISTS (SELECT 1 FROM public.users active_author "
        "            WHERE active_author.id = p.author_id AND active_author.is_active = TRUE) "
        "AND " + _POST_ACCESS_SQL + filter_sql
    )
    access_params = _access_params(user_id)

    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT COUNT(*) FROM public.social_posts p WHERE " + where_sql,
            access_params,
        )
        total_count = int(cursor.fetchone()[0] or 0)

        cursor.execute(
            _POST_SELECT_SQL
            + " WHERE " + where_sql
            + " ORDER BY p.created_at DESC, p.id DESC LIMIT %s OFFSET %s",
            [user_id, *access_params, page_size, offset],
        )
        rows = cursor.fetchall()

    items = [_serialize_post(row, user_id) for row in rows]
    return {
        "filter": feed_filter,
        **_pagination_payload(total_count, page, page_size, "posts", items),
    }


@transaction.atomic
def get_post(user_id, post_id):
    user_id = _parse_uuid(user_id, "user_id")
    post_id = _parse_uuid(post_id, "post_id")
    with connection.cursor() as cursor:
        _ensure_post_access(cursor, user_id, post_id)
        return _fetch_post(cursor, post_id, user_id)


@transaction.atomic
def toggle_post_reaction(user_id, post_id, reaction_type):
    user_id = _parse_uuid(user_id, "user_id")
    post_id = _parse_uuid(post_id, "post_id")
    reaction_type = str(reaction_type or "").strip().lower()
    if reaction_type not in ALLOWED_REACTIONS:
        raise ValueError("نوع واکنش معتبر نیست. مقادیر مجاز: cheer، inspiring، fire.")

    with connection.cursor() as cursor:
        _ensure_post_access(cursor, user_id, post_id)
        # Serialize toggles for the same post to avoid concurrent duplicate
        # reactions when two requests from the same user arrive together.
        cursor.execute("SELECT id FROM public.social_posts WHERE id = %s FOR UPDATE", [post_id])
        cursor.fetchone()
        cursor.execute(
            """
            SELECT reaction_type
            FROM public.social_post_reactions
            WHERE post_id = %s AND user_id = %s
            FOR UPDATE
            """,
            [post_id, user_id],
        )
        existing = cursor.fetchone()

        if existing and existing[0] == reaction_type:
            cursor.execute(
                "DELETE FROM public.social_post_reactions WHERE post_id = %s AND user_id = %s",
                [post_id, user_id],
            )
            action = "removed"
            notify_author = None
        elif existing:
            cursor.execute(
                """
                UPDATE public.social_post_reactions
                SET reaction_type = %s, updated_at = CURRENT_TIMESTAMP
                WHERE post_id = %s AND user_id = %s
                """,
                [reaction_type, post_id, user_id],
            )
            action = "updated"
            notify_author = None
        else:
            cursor.execute(
                """
                INSERT INTO public.social_post_reactions (post_id, user_id, reaction_type)
                VALUES (%s, %s, %s)
                """,
                [post_id, user_id, reaction_type],
            )
            action = "created"
            cursor.execute("SELECT author_id, content FROM public.social_posts WHERE id = %s", [post_id])
            post_row = cursor.fetchone()
            notify_author = post_row[0] if post_row and str(post_row[0]) != user_id else None
            if notify_author:
                _insert_notification(
                    cursor,
                    notify_author,
                    "social_reaction",
                    "واکنش جدید به پست شما",
                    "یکی از کاربران به پست شما واکنش نشان داد.",
                    {"post_id": post_id, "actor_user_id": user_id, "reaction_type": reaction_type},
                )

        cursor.execute(
            """
            SELECT
                COUNT(*)::INTEGER,
                COUNT(*) FILTER (WHERE reaction_type = 'cheer')::INTEGER,
                COUNT(*) FILTER (WHERE reaction_type = 'inspiring')::INTEGER,
                COUNT(*) FILTER (WHERE reaction_type = 'fire')::INTEGER
            FROM public.social_post_reactions
            WHERE post_id = %s
            """,
            [post_id],
        )
        counts = cursor.fetchone()
        cursor.execute(
            "SELECT reaction_type FROM public.social_post_reactions WHERE post_id = %s AND user_id = %s",
            [post_id, user_id],
        )
        my_reaction_row = cursor.fetchone()

    return {
        "post_id": post_id,
        "action": action,
        "my_reaction": my_reaction_row[0] if my_reaction_row else None,
        "reactions_count": int(counts[0] or 0),
        "reaction_counts": {
            "cheer": int(counts[1] or 0),
            "inspiring": int(counts[2] or 0),
            "fire": int(counts[3] or 0),
        },
    }


@transaction.atomic
def remove_post_reaction(user_id, post_id):
    user_id = _parse_uuid(user_id, "user_id")
    post_id = _parse_uuid(post_id, "post_id")
    with connection.cursor() as cursor:
        _ensure_post_access(cursor, user_id, post_id)
        cursor.execute("SELECT id FROM public.social_posts WHERE id = %s FOR UPDATE", [post_id])
        cursor.fetchone()
        cursor.execute(
            "DELETE FROM public.social_post_reactions WHERE post_id = %s AND user_id = %s",
            [post_id, user_id],
        )
        removed = cursor.rowcount > 0
        cursor.execute(
            """
            SELECT
                COUNT(*)::INTEGER,
                COUNT(*) FILTER (WHERE reaction_type = 'cheer')::INTEGER,
                COUNT(*) FILTER (WHERE reaction_type = 'inspiring')::INTEGER,
                COUNT(*) FILTER (WHERE reaction_type = 'fire')::INTEGER
            FROM public.social_post_reactions
            WHERE post_id = %s
            """,
            [post_id],
        )
        counts = cursor.fetchone()
    return {
        "post_id": post_id,
        "action": "removed" if removed else "unchanged",
        "my_reaction": None,
        "reactions_count": int(counts[0] or 0),
        "reaction_counts": {
            "cheer": int(counts[1] or 0),
            "inspiring": int(counts[2] or 0),
            "fire": int(counts[3] or 0),
        },
    }


@transaction.atomic
def get_post_comments(user_id, post_id, *, page=1, page_size=30):
    user_id = _parse_uuid(user_id, "user_id")
    post_id = _parse_uuid(post_id, "post_id")
    page, page_size, offset = _parse_pagination(page, page_size)

    with connection.cursor() as cursor:
        _ensure_post_access(cursor, user_id, post_id)
        cursor.execute(
            "SELECT COUNT(*) FROM public.social_post_comments WHERE post_id = %s AND deleted_at IS NULL",
            [post_id],
        )
        total_count = int(cursor.fetchone()[0] or 0)
        cursor.execute(
            """
            SELECT
                c.id,
                c.post_id,
                c.user_id,
                u.username,
                COALESCE(
                    NULLIF(BTRIM(up.display_name), ''),
                    NULLIF(BTRIM(CONCAT_WS(' ', u.first_name, u.last_name)), ''),
                    u.username
                ) AS display_name,
                up.avatar_url,
                c.body,
                c.parent_comment_id,
                c.created_at,
                c.updated_at,
                c.user_id = %s AS is_mine
            FROM public.social_post_comments c
            INNER JOIN public.users u ON u.id = c.user_id AND u.is_active = TRUE
            LEFT JOIN public.user_profiles up ON up.user_id = u.id
            WHERE c.post_id = %s AND c.deleted_at IS NULL
            ORDER BY c.created_at ASC, c.id ASC
            LIMIT %s OFFSET %s
            """,
            [user_id, post_id, page_size, offset],
        )
        rows = cursor.fetchall()

    comments = [
        {
            "id": str(row[0]),
            "post_id": str(row[1]),
            "author": {
                "id": str(row[2]),
                "username": row[3],
                "display_name": row[4] or row[3],
                "avatar_url": row[5],
            },
            "body": row[6],
            "parent_comment_id": str(row[7]) if row[7] else None,
            "created_at": _iso(row[8]),
            "updated_at": _iso(row[9]),
            "is_mine": bool(row[10]),
        }
        for row in rows
    ]
    return _pagination_payload(total_count, page, page_size, "comments", comments)


@transaction.atomic
def create_post_comment(user_id, post_id, body, parent_comment_id=None):
    user_id = _parse_uuid(user_id, "user_id")
    post_id = _parse_uuid(post_id, "post_id")
    body = _clean_body(body, "متن دیدگاه", MAX_COMMENT_LENGTH)
    parent_comment_id = _parse_uuid(parent_comment_id, "parent_comment_id") if parent_comment_id else None

    with connection.cursor() as cursor:
        post_access = _ensure_post_access(cursor, user_id, post_id)
        if parent_comment_id:
            cursor.execute(
                """
                SELECT id
                FROM public.social_post_comments
                WHERE id = %s AND post_id = %s AND deleted_at IS NULL
                """,
                [parent_comment_id, post_id],
            )
            if cursor.fetchone() is None:
                raise LookupError("دیدگاه والد پیدا نشد.")

        cursor.execute(
            """
            INSERT INTO public.social_post_comments (post_id, user_id, parent_comment_id, body)
            VALUES (%s, %s, %s, %s)
            RETURNING id, created_at, updated_at
            """,
            [post_id, user_id, parent_comment_id, body],
        )
        row = cursor.fetchone()
        comment_id = row[0]

        post_author_id = post_access[0]
        if str(post_author_id) != user_id:
            _insert_notification(
                cursor,
                post_author_id,
                "social_comment",
                "دیدگاه جدید برای پست شما",
                "یکی از کاربران برای پست شما دیدگاه نوشت.",
                {"post_id": post_id, "comment_id": str(comment_id), "actor_user_id": user_id},
            )

        cursor.execute(
            """
            SELECT
                u.username,
                COALESCE(
                    NULLIF(BTRIM(up.display_name), ''),
                    NULLIF(BTRIM(CONCAT_WS(' ', u.first_name, u.last_name)), ''),
                    u.username
                ) AS display_name,
                up.avatar_url
            FROM public.users u
            LEFT JOIN public.user_profiles up ON up.user_id = u.id
            WHERE u.id = %s
            """,
            [user_id],
        )
        author = cursor.fetchone()

    return {
        "id": str(comment_id),
        "post_id": post_id,
        "author": {
            "id": user_id,
            "username": author[0],
            "display_name": author[1] or author[0],
            "avatar_url": author[2],
        },
        "body": body,
        "parent_comment_id": parent_comment_id,
        "created_at": _iso(row[1]),
        "updated_at": _iso(row[2]),
        "is_mine": True,
    }


@transaction.atomic
def update_post_comment(user_id, comment_id, body):
    user_id = _parse_uuid(user_id, "user_id")
    comment_id = _parse_uuid(comment_id, "comment_id")
    body = _clean_body(body, "متن دیدگاه", MAX_COMMENT_LENGTH)
    with connection.cursor() as cursor:
        cursor.execute(
            """
            UPDATE public.social_post_comments
            SET body = %s, updated_at = CURRENT_TIMESTAMP
            WHERE id = %s AND user_id = %s AND deleted_at IS NULL
            RETURNING post_id, created_at, updated_at
            """,
            [body, comment_id, user_id],
        )
        row = cursor.fetchone()
        if row is None:
            raise LookupError("دیدگاه پیدا نشد یا اجازه ویرایش آن را ندارید.")
    return {
        "id": comment_id,
        "post_id": str(row[0]),
        "body": body,
        "created_at": _iso(row[1]),
        "updated_at": _iso(row[2]),
    }


@transaction.atomic
def delete_post_comment(user_id, comment_id):
    user_id = _parse_uuid(user_id, "user_id")
    comment_id = _parse_uuid(comment_id, "comment_id")
    with connection.cursor() as cursor:
        cursor.execute(
            """
            UPDATE public.social_post_comments c
            SET deleted_at = CURRENT_TIMESTAMP,
                updated_at = CURRENT_TIMESTAMP
            WHERE c.id = %s
              AND c.deleted_at IS NULL
              AND (
                  c.user_id = %s
                  OR EXISTS (
                      SELECT 1
                      FROM public.social_posts p
                      WHERE p.id = c.post_id AND p.author_id = %s AND p.deleted_at IS NULL
                  )
              )
            RETURNING c.id, c.post_id
            """,
            [comment_id, user_id, user_id],
        )
        row = cursor.fetchone()
    if row is None:
        raise LookupError("دیدگاه پیدا نشد یا اجازه حذف آن را ندارید.")
    return {"id": str(row[0]), "post_id": str(row[1]), "is_deleted": True}


@transaction.atomic
def get_social_summary(user_id):
    user_id = _parse_uuid(user_id, "user_id")
    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT
                (
                    SELECT COUNT(*)
                    FROM public.social_post_reactions r
                    WHERE r.user_id = %s
                      AND r.created_at >= (
                          (CURRENT_TIMESTAMP AT TIME ZONE profile_timezone.timezone)::date::timestamp
                          AT TIME ZONE profile_timezone.timezone
                      )
                ) AS energy_sent_today,
                (
                    SELECT COUNT(*)
                    FROM public.social_posts p
                    WHERE p.author_id = %s
                      AND p.deleted_at IS NULL
                      AND p.created_at >= (
                          (CURRENT_TIMESTAMP AT TIME ZONE profile_timezone.timezone)::date::timestamp
                          AT TIME ZONE profile_timezone.timezone
                      )
                ) AS posts_today,
                (
                    SELECT COUNT(*)
                    FROM public.friendships f
                    WHERE f.status = 'accepted'
                      AND (f.user_low_id = %s OR f.user_high_id = %s)
                ) AS friends_count,
                (
                    SELECT COUNT(*)
                    FROM public.community_group_memberships gm
                    WHERE gm.user_id = %s AND gm.status = 'active'
                ) AS groups_count
            FROM (
                SELECT COALESCE(
                    (SELECT timezone FROM public.user_profiles WHERE user_id = %s),
                    'Asia/Tehran'
                ) AS timezone
            ) profile_timezone
            """,
            [user_id, user_id, user_id, user_id, user_id, user_id],
        )
        row = cursor.fetchone()

    return {
        "energy_sent_today": int(row[0] or 0),
        "posts_today": int(row[1] or 0),
        "friends_count": int(row[2] or 0),
        "groups_count": int(row[3] or 0),
    }
