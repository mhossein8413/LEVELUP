import json
import math
from uuid import UUID

from django.db import connection, transaction


DEFAULT_PAGE_SIZE = 20
MAX_PAGE_SIZE = 50
GROUP_CATEGORIES = {"study", "fitness", "personal", "technology", "other"}
GROUP_VISIBILITIES = {"public", "private"}
GROUP_ROLES = {"owner", "admin", "member"}


# -----------------------------------------------------------------------------
# Shared helpers
# -----------------------------------------------------------------------------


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


def _clean_text(value, field_name, *, required=False, max_length=None):
    text = "" if value is None else str(value).strip()
    if required and not text:
        raise ValueError(f"{field_name} الزامی است.")
    if max_length is not None and len(text) > max_length:
        raise ValueError(f"{field_name} نباید بیشتر از {max_length} کاراکتر باشد.")
    return text


def _initials(value):
    parts = [part for part in str(value or "").split() if part]
    return "".join(part[0] for part in parts[:2]) or "?"


def _person_payload(user_id, username, display_name, avatar_url, is_online=None, last_seen_at=None):
    return {
        "id": str(user_id),
        "username": username,
        "display_name": display_name or username,
        "initials": _initials(display_name or username),
        "avatar_url": avatar_url,
        "is_online": bool(is_online) if is_online is not None else False,
        "last_seen_at": last_seen_at.isoformat() if last_seen_at else None,
    }


def _insert_notification(cursor, user_id, notification_type, title, body, payload):
    cursor.execute(
        """
        INSERT INTO public.notifications (
            user_id, type, title, body, payload
        )
        VALUES (%s, %s, %s, %s, %s::jsonb)
        """,
        [
            user_id,
            notification_type,
            title,
            body,
            json.dumps(payload, ensure_ascii=False),
        ],
    )


def _canonical_pair(first_user_id, second_user_id):
    first_uuid = UUID(str(first_user_id))
    second_uuid = UUID(str(second_user_id))
    if first_uuid == second_uuid:
        raise ValueError("نمی‌توانید خودتان را به فهرست دوستان اضافه کنید.")
    return (
        str(min(first_uuid, second_uuid)),
        str(max(first_uuid, second_uuid)),
    )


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


# -----------------------------------------------------------------------------
# Presence and overview
# -----------------------------------------------------------------------------


@transaction.atomic
def update_presence(user_id):
    user_id = _parse_uuid(user_id, "user_id")
    with connection.cursor() as cursor:
        cursor.execute(
            """
            INSERT INTO public.community_user_presence (user_id, last_seen_at)
            VALUES (%s, CURRENT_TIMESTAMP)
            ON CONFLICT (user_id)
            DO UPDATE SET last_seen_at = EXCLUDED.last_seen_at
            RETURNING last_seen_at
            """,
            [user_id],
        )
        row = cursor.fetchone()

    return {"last_seen_at": row[0].isoformat() if row and row[0] else None}


def get_community_overview(user_id):
    user_id = _parse_uuid(user_id, "user_id")
    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT
                (
                    SELECT COUNT(*)
                    FROM public.friendships f
                    WHERE f.status = 'accepted'
                      AND (f.user_low_id = %s OR f.user_high_id = %s)
                ) AS friends_count,
                (
                    SELECT COUNT(*)
                    FROM public.community_group_memberships gm
                    WHERE gm.user_id = %s
                      AND gm.status = 'active'
                ) AS groups_count,
                (
                    SELECT COUNT(*)
                    FROM public.friendships f
                    WHERE f.status = 'pending'
                      AND f.requested_by_id <> %s
                      AND (f.user_low_id = %s OR f.user_high_id = %s)
                ) AS incoming_friend_requests,
                (
                    SELECT COUNT(*)
                    FROM public.community_group_memberships gm
                    WHERE gm.user_id = %s
                      AND gm.status = 'invited'
                ) AS pending_group_invitations
            """,
            [user_id, user_id, user_id, user_id, user_id, user_id, user_id],
        )
        row = cursor.fetchone()

    return {
        "friends_count": int(row[0] or 0),
        "groups_count": int(row[1] or 0),
        "incoming_friend_requests": int(row[2] or 0),
        "pending_group_invitations": int(row[3] or 0),
    }


# -----------------------------------------------------------------------------
# Friends and friend requests
# -----------------------------------------------------------------------------


def get_friends(
    user_id,
    *,
    search=None,
    online_only=False,
    page=1,
    page_size=DEFAULT_PAGE_SIZE,
):
    user_id = _parse_uuid(user_id, "user_id")
    page, page_size, offset = _parse_pagination(page, page_size)
    search_text = str(search or "").strip()
    search_pattern = f"%{search_text}%"

    base_cte = """
        WITH friend_rows AS (
            SELECT
                f.id AS friendship_id,
                CASE
                    WHEN f.user_low_id = %s THEN f.user_high_id
                    ELSE f.user_low_id
                END AS friend_id
            FROM public.friendships f
            WHERE f.status = 'accepted'
              AND (f.user_low_id = %s OR f.user_high_id = %s)
        )
    """
    where_sql = """
        WHERE (
            %s = ''
            OR u.username ILIKE %s
            OR COALESCE(NULLIF(BTRIM(up.display_name), ''),
                        NULLIF(BTRIM(CONCAT_WS(' ', u.first_name, u.last_name)), ''),
                        u.username) ILIKE %s
        )
        AND (
            %s = FALSE
            OR p.last_seen_at >= CURRENT_TIMESTAMP - INTERVAL '2 minutes'
        )
    """

    with connection.cursor() as cursor:
        cursor.execute(
            base_cte
            + """
            SELECT COUNT(*)
            FROM friend_rows fr
            INNER JOIN public.users u ON u.id = fr.friend_id AND u.is_active = TRUE
            LEFT JOIN public.user_profiles up ON up.user_id = u.id
            LEFT JOIN public.community_user_presence p ON p.user_id = u.id
            """
            + where_sql,
            [user_id, user_id, user_id, search_text, search_pattern, search_pattern, bool(online_only)],
        )
        total_count = int(cursor.fetchone()[0] or 0)

        cursor.execute(
            base_cte
            + """
            SELECT
                fr.friendship_id,
                u.id,
                u.username,
                COALESCE(
                    NULLIF(BTRIM(up.display_name), ''),
                    NULLIF(BTRIM(CONCAT_WS(' ', u.first_name, u.last_name)), ''),
                    u.username
                ) AS display_name,
                up.avatar_url,
                p.last_seen_at,
                COALESCE(
                    p.last_seen_at >= CURRENT_TIMESTAMP - INTERVAL '2 minutes',
                    FALSE
                ) AS is_online
            FROM friend_rows fr
            INNER JOIN public.users u ON u.id = fr.friend_id AND u.is_active = TRUE
            LEFT JOIN public.user_profiles up ON up.user_id = u.id
            LEFT JOIN public.community_user_presence p ON p.user_id = u.id
            """
            + where_sql
            + " ORDER BY display_name ASC, u.username ASC LIMIT %s OFFSET %s",
            [
                user_id,
                user_id,
                user_id,
                search_text,
                search_pattern,
                search_pattern,
                bool(online_only),
                page_size,
                offset,
            ],
        )
        rows = cursor.fetchall()

    friends = []
    for row in rows:
        item = _person_payload(row[1], row[2], row[3], row[4], row[6], row[5])
        item["friendship_id"] = str(row[0])
        friends.append(item)

    return _pagination_payload(total_count, page, page_size, "friends", friends)


def search_users(user_id, query, *, page=1, page_size=DEFAULT_PAGE_SIZE):
    user_id = _parse_uuid(user_id, "user_id")
    query_text = _clean_text(query, "عبارت جست‌وجو", required=True, max_length=254)
    if len(query_text) < 3:
        raise ValueError("برای جست‌وجو حداقل ۳ کاراکتر وارد کنید.")

    page, page_size, offset = _parse_pagination(page, page_size)
    pattern = f"%{query_text}%"
    exact_identifier = query_text.lower()

    relation_join = """
        LEFT JOIN public.friendships f
          ON f.user_low_id = LEAST(u.id, %s::uuid)
         AND f.user_high_id = GREATEST(u.id, %s::uuid)
    """

    filters = """
        WHERE u.id <> %s
          AND u.is_active = TRUE
          AND COALESCE(pref.allow_friend_requests, TRUE) = TRUE
          AND (
                COALESCE(pref.profile_visibility, 'friends') <> 'private'
                OR LOWER(u.username) = %s
                OR LOWER(COALESCE(u.email, '')) = %s
          )
          AND (
                LOWER(u.username) = %s
                OR LOWER(COALESCE(u.email, '')) = %s
                OR u.username ILIKE %s
                OR COALESCE(NULLIF(BTRIM(up.display_name), ''),
                            NULLIF(BTRIM(CONCAT_WS(' ', u.first_name, u.last_name)), ''),
                            u.username) ILIKE %s
          )
    """

    params = [
        user_id,
        user_id,
        user_id,
        exact_identifier,
        exact_identifier,
        exact_identifier,
        exact_identifier,
        pattern,
        pattern,
    ]

    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT COUNT(*)
            FROM public.users u
            LEFT JOIN public.user_profiles up ON up.user_id = u.id
            LEFT JOIN public.user_preferences pref ON pref.user_id = u.id
            """
            + relation_join
            + filters,
            params,
        )
        total_count = int(cursor.fetchone()[0] or 0)

        cursor.execute(
            """
            SELECT
                u.id,
                u.username,
                COALESCE(
                    NULLIF(BTRIM(up.display_name), ''),
                    NULLIF(BTRIM(CONCAT_WS(' ', u.first_name, u.last_name)), ''),
                    u.username
                ) AS display_name,
                up.avatar_url,
                p.last_seen_at,
                COALESCE(
                    p.last_seen_at >= CURRENT_TIMESTAMP - INTERVAL '2 minutes',
                    FALSE
                ) AS is_online,
                f.id AS friendship_id,
                f.status AS friendship_status,
                f.requested_by_id,
                COALESCE(pref.allow_friend_requests, TRUE) AS allow_friend_requests
            FROM public.users u
            LEFT JOIN public.user_profiles up ON up.user_id = u.id
            LEFT JOIN public.user_preferences pref ON pref.user_id = u.id
            """
            + relation_join
            + " LEFT JOIN public.community_user_presence p ON p.user_id = u.id "
            + filters
            + " ORDER BY display_name ASC, u.username ASC LIMIT %s OFFSET %s",
            params + [page_size, offset],
        )
        rows = cursor.fetchall()

    users = []
    for row in rows:
        friendship_status = row[7]
        requested_by = str(row[8]) if row[8] else None
        if not friendship_status:
            relation = "none"
        elif friendship_status == "accepted":
            relation = "friends"
        elif friendship_status == "pending" and requested_by == user_id:
            relation = "outgoing"
        elif friendship_status == "pending":
            relation = "incoming"
        else:
            relation = friendship_status

        item = _person_payload(row[0], row[1], row[2], row[3], row[5], row[4])
        item.update(
            {
                "relationship_status": relation,
                "can_send_request": relation in {"none", "rejected", "cancelled"}
                and bool(row[9]),
            }
        )
        users.append(item)

    return _pagination_payload(total_count, page, page_size, "users", users)


@transaction.atomic
def send_friend_request(user_id, identifier):
    user_id = _parse_uuid(user_id, "user_id")
    identifier = _clean_text(identifier, "نام کاربری یا ایمیل", required=True, max_length=254)

    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT
                u.id,
                u.username,
                COALESCE(
                    NULLIF(BTRIM(up.display_name), ''),
                    NULLIF(BTRIM(CONCAT_WS(' ', u.first_name, u.last_name)), ''),
                    u.username
                ) AS display_name,
                COALESCE(pref.allow_friend_requests, TRUE) AS allow_friend_requests
            FROM public.users u
            LEFT JOIN public.user_profiles up ON up.user_id = u.id
            LEFT JOIN public.user_preferences pref ON pref.user_id = u.id
            WHERE u.is_active = TRUE
              AND (
                    LOWER(u.username) = LOWER(%s)
                    OR LOWER(COALESCE(u.email, '')) = LOWER(%s)
              )
            LIMIT 1
            """,
            [identifier, identifier],
        )
        target = cursor.fetchone()

        if target is None:
            raise LookupError("کاربری با این نام کاربری یا ایمیل پیدا نشد.")

        target_id, target_username, target_name, allow_requests = target
        target_id = str(target_id)
        if target_id == user_id:
            raise ValueError("نمی‌توانید برای خودتان درخواست دوستی ارسال کنید.")
        if not allow_requests:
            raise PermissionError("این کاربر دریافت درخواست دوستی را غیرفعال کرده است.")

        low_id, high_id = _canonical_pair(user_id, target_id)
        cursor.execute(
            """
            SELECT id, requested_by_id, status
            FROM public.friendships
            WHERE user_low_id = %s AND user_high_id = %s
            FOR UPDATE
            """,
            [low_id, high_id],
        )
        existing = cursor.fetchone()

        if existing:
            friendship_id, requested_by, current_status = existing
            if current_status == "accepted":
                raise ValueError("این کاربر در حال حاضر در فهرست دوستان شماست.")
            if current_status == "pending":
                if str(requested_by) == user_id:
                    raise ValueError("درخواست دوستی قبلاً برای این کاربر ارسال شده است.")
                cursor.execute(
                    """
                    UPDATE public.friendships
                    SET status = 'accepted', responded_at = CURRENT_TIMESTAMP,
                        updated_at = CURRENT_TIMESTAMP
                    WHERE id = %s
                    RETURNING id
                    """,
                    [friendship_id],
                )
                friendship_id = cursor.fetchone()[0]
                _insert_notification(
                    cursor,
                    requested_by,
                    "friend_request_accepted",
                    "درخواست دوستی پذیرفته شد",
                    f"{target_name} درخواست دوستی شما را پذیرفت.",
                    {"friendship_id": str(friendship_id), "user_id": user_id},
                )
                result_status = "accepted"
            else:
                cursor.execute(
                    """
                    UPDATE public.friendships
                    SET requested_by_id = %s,
                        status = 'pending',
                        created_at = CURRENT_TIMESTAMP,
                        responded_at = NULL,
                        updated_at = CURRENT_TIMESTAMP
                    WHERE id = %s
                    RETURNING id
                    """,
                    [user_id, friendship_id],
                )
                friendship_id = cursor.fetchone()[0]
                result_status = "pending"
        else:
            cursor.execute(
                """
                INSERT INTO public.friendships (
                    user_low_id, user_high_id, requested_by_id, status
                )
                VALUES (%s, %s, %s, 'pending')
                RETURNING id
                """,
                [low_id, high_id, user_id],
            )
            friendship_id = cursor.fetchone()[0]
            result_status = "pending"

        if result_status == "pending":
            requester_name = "کاربر LEVEL UP"
            cursor.execute(
                """
                SELECT COALESCE(
                    NULLIF(BTRIM(up.display_name), ''),
                    NULLIF(BTRIM(CONCAT_WS(' ', u.first_name, u.last_name)), ''),
                    u.username
                )
                FROM public.users u
                LEFT JOIN public.user_profiles up ON up.user_id = u.id
                WHERE u.id = %s
                """,
                [user_id],
            )
            name_row = cursor.fetchone()
            if name_row and name_row[0]:
                requester_name = name_row[0]
            _insert_notification(
                cursor,
                target_id,
                "friend_request",
                "درخواست دوستی جدید",
                f"{requester_name} برای شما درخواست دوستی فرستاد.",
                {"friendship_id": str(friendship_id), "user_id": user_id},
            )

    return {
        "friendship": {
            "id": str(friendship_id),
            "user_id": target_id,
            "username": target_username,
            "display_name": target_name,
            "status": result_status,
        }
    }


def get_friend_requests(user_id):
    user_id = _parse_uuid(user_id, "user_id")
    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT
                f.id,
                f.requested_by_id,
                f.created_at,
                u.id,
                u.username,
                COALESCE(
                    NULLIF(BTRIM(up.display_name), ''),
                    NULLIF(BTRIM(CONCAT_WS(' ', u.first_name, u.last_name)), ''),
                    u.username
                ) AS display_name,
                up.avatar_url,
                CASE WHEN f.requested_by_id = %s THEN 'outgoing' ELSE 'incoming' END AS direction
            FROM public.friendships f
            INNER JOIN public.users u
              ON u.id = CASE
                    WHEN f.requested_by_id = %s THEN
                        CASE WHEN f.user_low_id = %s THEN f.user_high_id ELSE f.user_low_id END
                    ELSE f.requested_by_id
                 END
            LEFT JOIN public.user_profiles up ON up.user_id = u.id
            WHERE f.status = 'pending'
              AND (f.user_low_id = %s OR f.user_high_id = %s)
            ORDER BY f.created_at DESC, f.id DESC
            """,
            [user_id, user_id, user_id, user_id, user_id],
        )
        rows = cursor.fetchall()

    incoming, outgoing = [], []
    for row in rows:
        item = _person_payload(row[3], row[4], row[5], row[6])
        item.update(
            {
                "request_id": str(row[0]),
                "created_at": row[2].isoformat() if row[2] else None,
                "direction": row[7],
            }
        )
        (outgoing if row[7] == "outgoing" else incoming).append(item)

    return {
        "incoming_count": len(incoming),
        "outgoing_count": len(outgoing),
        "incoming": incoming,
        "outgoing": outgoing,
    }


@transaction.atomic
def respond_friend_request(user_id, request_id, action):
    user_id = _parse_uuid(user_id, "user_id")
    request_id = _parse_uuid(request_id, "request_id")
    if action not in {"accept", "reject", "cancel"}:
        raise ValueError("عملیات درخواست دوستی معتبر نیست.")

    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT id, user_low_id, user_high_id, requested_by_id, status
            FROM public.friendships
            WHERE id = %s
            FOR UPDATE
            """,
            [request_id],
        )
        row = cursor.fetchone()
        if row is None:
            raise LookupError("درخواست دوستی موردنظر پیدا نشد.")

        _, low_id, high_id, requested_by, current_status = row
        low_id, high_id, requested_by = str(low_id), str(high_id), str(requested_by)
        recipient_id = high_id if requested_by == low_id else low_id

        if current_status != "pending":
            raise ValueError("این درخواست قبلاً تعیین تکلیف شده است.")
        if action in {"accept", "reject"} and recipient_id != user_id:
            raise PermissionError("فقط دریافت‌کننده درخواست می‌تواند به آن پاسخ دهد.")
        if action == "cancel" and requested_by != user_id:
            raise PermissionError("فقط ارسال‌کننده درخواست می‌تواند آن را لغو کند.")

        new_status = {"accept": "accepted", "reject": "rejected", "cancel": "cancelled"}[action]
        cursor.execute(
            """
            UPDATE public.friendships
            SET status = %s,
                responded_at = CURRENT_TIMESTAMP,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = %s
            RETURNING id, status
            """,
            [new_status, request_id],
        )
        updated = cursor.fetchone()

        if action in {"accept", "reject"}:
            actor_row = None
            cursor.execute(
                """
                SELECT COALESCE(
                    NULLIF(BTRIM(up.display_name), ''),
                    NULLIF(BTRIM(CONCAT_WS(' ', u.first_name, u.last_name)), ''),
                    u.username
                )
                FROM public.users u
                LEFT JOIN public.user_profiles up ON up.user_id = u.id
                WHERE u.id = %s
                """,
                [user_id],
            )
            actor_row = cursor.fetchone()
            actor_name = actor_row[0] if actor_row and actor_row[0] else "کاربر LEVEL UP"
            title = "درخواست دوستی پذیرفته شد" if action == "accept" else "درخواست دوستی رد شد"
            body = f"{actor_name} درخواست دوستی شما را {'پذیرفت' if action == 'accept' else 'نپذیرفت'}."
            _insert_notification(
                cursor,
                requested_by,
                "friend_request_accepted" if action == "accept" else "friend_request_rejected",
                title,
                body,
                {"friendship_id": request_id, "user_id": user_id},
            )

    return {"request_id": str(updated[0]), "status": updated[1]}


@transaction.atomic
def remove_friend(user_id, friend_id):
    user_id = _parse_uuid(user_id, "user_id")
    friend_id = _parse_uuid(friend_id, "friend_id")
    low_id, high_id = _canonical_pair(user_id, friend_id)

    with connection.cursor() as cursor:
        cursor.execute(
            """
            UPDATE public.friendships
            SET status = 'cancelled',
                responded_at = CURRENT_TIMESTAMP,
                updated_at = CURRENT_TIMESTAMP
            WHERE user_low_id = %s
              AND user_high_id = %s
              AND status = 'accepted'
            RETURNING id
            """,
            [low_id, high_id],
        )
        row = cursor.fetchone()

    if row is None:
        raise LookupError("رابطه دوستی فعالی بین این دو کاربر پیدا نشد.")
    return {"friendship_id": str(row[0]), "status": "removed"}


# -----------------------------------------------------------------------------
# Groups
# -----------------------------------------------------------------------------


def _group_select_sql():
    return """
        SELECT
            g.id,
            g.name,
            g.description,
            g.category,
            g.visibility,
            g.creator_id,
            COALESCE(
                NULLIF(BTRIM(owner_profile.display_name), ''),
                NULLIF(BTRIM(CONCAT_WS(' ', owner.first_name, owner.last_name)), ''),
                owner.username
            ) AS creator_display_name,
            owner_profile.avatar_url,
            g.max_members,
            g.created_at,
            COALESCE(member_stats.member_count, 0) AS member_count,
            my_membership.status AS my_membership_status,
            my_membership.role AS my_role
        FROM public.community_groups g
        INNER JOIN public.users owner ON owner.id = g.creator_id
        LEFT JOIN public.user_profiles owner_profile ON owner_profile.user_id = owner.id
        LEFT JOIN LATERAL (
            SELECT COUNT(*)::INTEGER AS member_count
            FROM public.community_group_memberships gm
            WHERE gm.group_id = g.id AND gm.status = 'active'
        ) member_stats ON TRUE
        LEFT JOIN public.community_group_memberships my_membership
          ON my_membership.group_id = g.id
         AND my_membership.user_id = %s
    """


def _serialize_group(row):
    return {
        "id": str(row[0]),
        "name": row[1],
        "description": row[2] or "",
        "category": row[3],
        "visibility": row[4],
        "creator": {
            "id": str(row[5]),
            "display_name": row[6],
            "avatar_url": row[7],
        },
        "max_members": row[8],
        "created_at": row[9].isoformat() if row[9] else None,
        "member_count": int(row[10] or 0),
        "membership_status": row[11],
        "my_role": row[12],
        "is_member": row[11] == "active",
        "is_full": row[8] is not None and int(row[10] or 0) >= int(row[8]),
    }


@transaction.atomic
def create_group(user_id, data):
    user_id = _parse_uuid(user_id, "user_id")
    name = _clean_text(data.get("name"), "نام گروه", required=True, max_length=100)
    description = _clean_text(data.get("description"), "توضیحات گروه", max_length=1000)
    category = _clean_text(data.get("category", "other"), "دسته‌بندی", required=True)
    visibility = _clean_text(data.get("visibility", "public"), "سطح دسترسی", required=True)

    if category not in GROUP_CATEGORIES:
        raise ValueError("دسته‌بندی گروه معتبر نیست.")
    if visibility not in GROUP_VISIBILITIES:
        raise ValueError("سطح دسترسی گروه باید public یا private باشد.")

    max_members = data.get("max_members")
    if max_members in (None, ""):
        max_members = None
    else:
        try:
            max_members = int(max_members)
        except (TypeError, ValueError, OverflowError):
            raise ValueError("حداکثر اعضای گروه باید عدد صحیح باشد.")
        if max_members < 2 or max_members > 500:
            raise ValueError("حداکثر اعضای گروه باید بین ۲ تا ۵۰۰ نفر باشد.")

    with connection.cursor() as cursor:
        cursor.execute(
            """
            INSERT INTO public.community_groups (
                creator_id, name, description, category, visibility, max_members
            )
            VALUES (%s, %s, %s, %s, %s, %s)
            RETURNING id, created_at
            """,
            [user_id, name, description, category, visibility, max_members],
        )
        group_id, created_at = cursor.fetchone()
        cursor.execute(
            """
            INSERT INTO public.community_group_memberships (
                group_id, user_id, role, status, responded_at
            )
            VALUES (%s, %s, 'owner', 'active', CURRENT_TIMESTAMP)
            """,
            [group_id, user_id],
        )

    return {
        "id": str(group_id),
        "name": name,
        "description": description,
        "category": category,
        "visibility": visibility,
        "max_members": max_members,
        "created_at": created_at.isoformat() if created_at else None,
        "member_count": 1,
        "membership_status": "active",
        "my_role": "owner",
        "is_member": True,
    }


def get_my_groups(user_id, *, page=1, page_size=DEFAULT_PAGE_SIZE):
    user_id = _parse_uuid(user_id, "user_id")
    page, page_size, offset = _parse_pagination(page, page_size)
    base = _group_select_sql() + """
        INNER JOIN public.community_group_memberships current_membership
          ON current_membership.group_id = g.id
         AND current_membership.user_id = %s
         AND current_membership.status = 'active'
        WHERE g.is_active = TRUE
    """
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT COUNT(*) FROM public.community_groups g "
            "INNER JOIN public.community_group_memberships gm "
            "ON gm.group_id = g.id AND gm.user_id = %s AND gm.status = 'active' "
            "WHERE g.is_active = TRUE",
            [user_id],
        )
        total_count = int(cursor.fetchone()[0] or 0)
        cursor.execute(
            base + " ORDER BY g.created_at DESC, g.id DESC LIMIT %s OFFSET %s",
            [user_id, user_id, page_size, offset],
        )
        rows = cursor.fetchall()

    return _pagination_payload(total_count, page, page_size, "groups", [_serialize_group(row) for row in rows])


def explore_groups(
    user_id,
    *,
    search=None,
    category=None,
    page=1,
    page_size=DEFAULT_PAGE_SIZE,
):
    user_id = _parse_uuid(user_id, "user_id")
    page, page_size, offset = _parse_pagination(page, page_size)
    search_text = str(search or "").strip()
    pattern = f"%{search_text}%"
    category_value = str(category or "all").strip()
    if category_value not in {"", "all", *GROUP_CATEGORIES}:
        raise ValueError("دسته‌بندی انتخاب‌شده معتبر نیست.")

    filter_sql = """
        WHERE g.is_active = TRUE
          AND g.visibility = 'public'
          AND (%s = '' OR g.name ILIKE %s OR g.description ILIKE %s)
          AND (%s IN ('', 'all') OR g.category = %s)
    """
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT COUNT(*) FROM public.community_groups g " + filter_sql,
            [search_text, pattern, pattern, category_value, category_value],
        )
        total_count = int(cursor.fetchone()[0] or 0)

        cursor.execute(
            _group_select_sql()
            + filter_sql
            + " ORDER BY member_count DESC, g.created_at DESC LIMIT %s OFFSET %s",
            [
                user_id,
                search_text,
                pattern,
                pattern,
                category_value,
                category_value,
                page_size,
                offset,
            ],
        )
        rows = cursor.fetchall()

    return _pagination_payload(total_count, page, page_size, "groups", [_serialize_group(row) for row in rows])


def get_group_detail(user_id, group_id):
    user_id = _parse_uuid(user_id, "user_id")
    group_id = _parse_uuid(group_id, "group_id")
    with connection.cursor() as cursor:
        cursor.execute(
            _group_select_sql()
            + " WHERE g.id = %s AND g.is_active = TRUE "
            + "AND (g.visibility = 'public' OR my_membership.status = 'active')",
            [user_id, group_id],
        )
        row = cursor.fetchone()

        if row is None:
            raise LookupError("گروه پیدا نشد یا اجازه مشاهده آن را ندارید.")

        group = _serialize_group(row)
        cursor.execute(
            """
            SELECT
                u.id,
                u.username,
                COALESCE(
                    NULLIF(BTRIM(up.display_name), ''),
                    NULLIF(BTRIM(CONCAT_WS(' ', u.first_name, u.last_name)), ''),
                    u.username
                ) AS display_name,
                up.avatar_url,
                gm.role,
                p.last_seen_at,
                COALESCE(p.last_seen_at >= CURRENT_TIMESTAMP - INTERVAL '2 minutes', FALSE) AS is_online
            FROM public.community_group_memberships gm
            INNER JOIN public.users u ON u.id = gm.user_id
            LEFT JOIN public.user_profiles up ON up.user_id = u.id
            LEFT JOIN public.community_user_presence p ON p.user_id = u.id
            WHERE gm.group_id = %s AND gm.status = 'active'
            ORDER BY CASE gm.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END,
                     display_name ASC
            LIMIT 12
            """,
            [group_id],
        )
        member_rows = cursor.fetchall()

    group["members_preview"] = []
    for member in member_rows:
        item = _person_payload(member[0], member[1], member[2], member[3], member[6], member[5])
        item["role"] = member[4]
        group["members_preview"].append(item)
    return group


@transaction.atomic
def join_group(user_id, group_id):
    user_id = _parse_uuid(user_id, "user_id")
    group_id = _parse_uuid(group_id, "group_id")
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT visibility, max_members, is_active FROM public.community_groups WHERE id = %s FOR UPDATE",
            [group_id],
        )
        group_row = cursor.fetchone()
        if group_row is None or not group_row[2]:
            raise LookupError("گروه موردنظر پیدا نشد.")

        visibility, max_members, is_active = group_row
        cursor.execute(
            """
            SELECT id, status, role
            FROM public.community_group_memberships
            WHERE group_id = %s AND user_id = %s
            FOR UPDATE
            """,
            [group_id, user_id],
        )
        existing = cursor.fetchone()
        if existing and existing[1] == "active":
            raise ValueError("شما هم‌اکنون عضو این گروه هستید.")
        if existing and existing[1] == "invited":
            raise ValueError("برای عضویت، دعوت‌نامه گروه را از بخش دعوت‌ها بپذیرید.")
        if existing and existing[1] == "requested":
            raise ValueError("درخواست عضویت شما قبلاً ارسال شده و در انتظار بررسی است.")

        if visibility == "public":
            cursor.execute(
                "SELECT COUNT(*) FROM public.community_group_memberships WHERE group_id = %s AND status = 'active'",
                [group_id],
            )
            member_count = int(cursor.fetchone()[0] or 0)
            if max_members is not None and member_count >= int(max_members):
                raise ValueError("ظرفیت این گروه تکمیل شده است.")
            next_status = "active"
            responded_at = "CURRENT_TIMESTAMP"
        else:
            next_status = "requested"
            responded_at = "NULL"

        if existing:
            cursor.execute(
                f"""
                UPDATE public.community_group_memberships
                SET status = %s,
                    role = 'member',
                    invited_by_user_id = NULL,
                    created_at = CURRENT_TIMESTAMP,
                    responded_at = {responded_at},
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = %s
                RETURNING id
                """,
                [next_status, existing[0]],
            )
            membership_id = cursor.fetchone()[0]
        else:
            cursor.execute(
                f"""
                INSERT INTO public.community_group_memberships (
                    group_id, user_id, role, status, responded_at
                )
                VALUES (%s, %s, 'member', %s, {responded_at})
                RETURNING id
                """,
                [group_id, user_id, next_status],
            )
            membership_id = cursor.fetchone()[0]

        if next_status == "requested":
            cursor.execute(
                "SELECT creator_id, name FROM public.community_groups WHERE id = %s",
                [group_id],
            )
            owner_id, group_name = cursor.fetchone()
            cursor.execute(
                """
                SELECT COALESCE(
                    NULLIF(BTRIM(up.display_name), ''),
                    NULLIF(BTRIM(CONCAT_WS(' ', u.first_name, u.last_name)), ''),
                    u.username
                )
                FROM public.users u
                LEFT JOIN public.user_profiles up ON up.user_id = u.id
                WHERE u.id = %s
                """,
                [user_id],
            )
            name_row = cursor.fetchone()
            requester_name = name_row[0] if name_row and name_row[0] else "یک کاربر"
            _insert_notification(
                cursor,
                owner_id,
                "group_join_request",
                "درخواست عضویت جدید",
                f"{requester_name} درخواست عضویت در گروه «{group_name}» را ارسال کرد.",
                {"group_id": str(group_id), "membership_id": str(membership_id)},
            )

    return {"membership_id": str(membership_id), "status": next_status}


@transaction.atomic
def leave_group(user_id, group_id):
    user_id = _parse_uuid(user_id, "user_id")
    group_id = _parse_uuid(group_id, "group_id")
    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT id, role, status
            FROM public.community_group_memberships
            WHERE group_id = %s AND user_id = %s
            FOR UPDATE
            """,
            [group_id, user_id],
        )
        row = cursor.fetchone()
        if row is None or row[2] != "active":
            raise LookupError("عضویت فعالی برای شما در این گروه ثبت نشده است.")
        if row[1] == "owner":
            raise ValueError("سازنده گروه نمی‌تواند بدون انتقال مالکیت از گروه خارج شود.")
        cursor.execute(
            """
            UPDATE public.community_group_memberships
            SET status = 'left', updated_at = CURRENT_TIMESTAMP,
                responded_at = CURRENT_TIMESTAMP
            WHERE id = %s
            RETURNING id
            """,
            [row[0]],
        )
        membership_id = cursor.fetchone()[0]
    return {"membership_id": str(membership_id), "status": "left"}


def get_group_members(user_id, group_id, *, page=1, page_size=DEFAULT_PAGE_SIZE):
    user_id = _parse_uuid(user_id, "user_id")
    group_id = _parse_uuid(group_id, "group_id")
    page, page_size, offset = _parse_pagination(page, page_size)
    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT g.visibility,
                   EXISTS (
                       SELECT 1 FROM public.community_group_memberships gm
                       WHERE gm.group_id = g.id AND gm.user_id = %s AND gm.status = 'active'
                   )
            FROM public.community_groups g
            WHERE g.id = %s AND g.is_active = TRUE
            """,
            [user_id, group_id],
        )
        permission = cursor.fetchone()
        if permission is None:
            raise LookupError("گروه موردنظر پیدا نشد.")
        if permission[0] != "public" and not permission[1]:
            raise PermissionError("برای مشاهده اعضای این گروه باید عضو آن باشید.")

        cursor.execute(
            "SELECT COUNT(*) FROM public.community_group_memberships WHERE group_id = %s AND status = 'active'",
            [group_id],
        )
        total_count = int(cursor.fetchone()[0] or 0)
        cursor.execute(
            """
            SELECT
                u.id,
                u.username,
                COALESCE(
                    NULLIF(BTRIM(up.display_name), ''),
                    NULLIF(BTRIM(CONCAT_WS(' ', u.first_name, u.last_name)), ''),
                    u.username
                ) AS display_name,
                up.avatar_url,
                gm.role,
                gm.created_at,
                p.last_seen_at,
                COALESCE(p.last_seen_at >= CURRENT_TIMESTAMP - INTERVAL '2 minutes', FALSE) AS is_online
            FROM public.community_group_memberships gm
            INNER JOIN public.users u ON u.id = gm.user_id
            LEFT JOIN public.user_profiles up ON up.user_id = u.id
            LEFT JOIN public.community_user_presence p ON p.user_id = u.id
            WHERE gm.group_id = %s AND gm.status = 'active'
            ORDER BY CASE gm.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END,
                     display_name ASC
            LIMIT %s OFFSET %s
            """,
            [group_id, page_size, offset],
        )
        rows = cursor.fetchall()

    members = []
    for row in rows:
        item = _person_payload(row[0], row[1], row[2], row[3], row[7], row[6])
        item.update({"role": row[4], "joined_at": row[5].isoformat() if row[5] else None})
        members.append(item)
    return _pagination_payload(total_count, page, page_size, "members", members)


@transaction.atomic
def invite_friend_to_group(user_id, group_id, friend_id):
    user_id = _parse_uuid(user_id, "user_id")
    group_id = _parse_uuid(group_id, "group_id")
    friend_id = _parse_uuid(friend_id, "friend_id")
    if user_id == friend_id:
        raise ValueError("نمی‌توانید خودتان را به گروه دعوت کنید.")

    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT role
            FROM public.community_group_memberships
            WHERE group_id = %s AND user_id = %s AND status = 'active'
            FOR UPDATE
            """,
            [group_id, user_id],
        )
        actor = cursor.fetchone()
        if actor is None or actor[0] not in {"owner", "admin"}:
            raise PermissionError("فقط مالک یا مدیر گروه می‌تواند عضو جدید دعوت کند.")

        low_id, high_id = _canonical_pair(user_id, friend_id)
        cursor.execute(
            "SELECT status FROM public.friendships WHERE user_low_id = %s AND user_high_id = %s",
            [low_id, high_id],
        )
        friendship = cursor.fetchone()
        if friendship is None or friendship[0] != "accepted":
            raise PermissionError("فقط می‌توانید یکی از دوستان خود را به گروه دعوت کنید.")

        cursor.execute(
            "SELECT name, max_members FROM public.community_groups WHERE id = %s AND is_active = TRUE FOR UPDATE",
            [group_id],
        )
        group_row = cursor.fetchone()
        if group_row is None:
            raise LookupError("گروه موردنظر پیدا نشد.")
        group_name, max_members = group_row

        cursor.execute(
            """
            SELECT id, status
            FROM public.community_group_memberships
            WHERE group_id = %s AND user_id = %s
            FOR UPDATE
            """,
            [group_id, friend_id],
        )
        existing = cursor.fetchone()
        if existing and existing[1] == "active":
            raise ValueError("این کاربر هم‌اکنون عضو گروه است.")
        if existing and existing[1] in {"invited", "requested"}:
            raise ValueError("برای این کاربر دعوت یا درخواست عضویت فعالی وجود دارد.")

        cursor.execute(
            "SELECT COUNT(*) FROM public.community_group_memberships WHERE group_id = %s AND status = 'active'",
            [group_id],
        )
        active_count = int(cursor.fetchone()[0] or 0)
        if max_members is not None and active_count >= int(max_members):
            raise ValueError("ظرفیت این گروه تکمیل شده است.")

        if existing:
            cursor.execute(
                """
                UPDATE public.community_group_memberships
                SET role = 'member', status = 'invited', invited_by_user_id = %s,
                    created_at = CURRENT_TIMESTAMP, responded_at = NULL,
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = %s
                RETURNING id
                """,
                [user_id, existing[0]],
            )
            membership_id = cursor.fetchone()[0]
        else:
            cursor.execute(
                """
                INSERT INTO public.community_group_memberships (
                    group_id, user_id, role, status, invited_by_user_id
                )
                VALUES (%s, %s, 'member', 'invited', %s)
                RETURNING id
                """,
                [group_id, friend_id, user_id],
            )
            membership_id = cursor.fetchone()[0]

        cursor.execute(
            """
            SELECT COALESCE(
                NULLIF(BTRIM(up.display_name), ''),
                NULLIF(BTRIM(CONCAT_WS(' ', u.first_name, u.last_name)), ''),
                u.username
            )
            FROM public.users u
            LEFT JOIN public.user_profiles up ON up.user_id = u.id
            WHERE u.id = %s
            """,
            [user_id],
        )
        name_row = cursor.fetchone()
        inviter_name = name_row[0] if name_row and name_row[0] else "یکی از دوستان شما"
        _insert_notification(
            cursor,
            friend_id,
            "group_invitation",
            "دعوت به عضویت در گروه",
            f"{inviter_name} شما را به گروه «{group_name}» دعوت کرده است.",
            {"group_id": str(group_id), "membership_id": str(membership_id)},
        )

    return {"membership_id": str(membership_id), "group_id": group_id, "user_id": friend_id, "status": "invited"}


def get_group_invitations(user_id, *, page=1, page_size=DEFAULT_PAGE_SIZE):
    user_id = _parse_uuid(user_id, "user_id")
    page, page_size, offset = _parse_pagination(page, page_size)
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT COUNT(*) FROM public.community_group_memberships WHERE user_id = %s AND status = 'invited'",
            [user_id],
        )
        total_count = int(cursor.fetchone()[0] or 0)
        cursor.execute(
            """
            SELECT
                gm.id,
                g.id,
                g.name,
                g.description,
                g.category,
                g.visibility,
                gm.created_at,
                inviter.id,
                inviter.username,
                COALESCE(
                    NULLIF(BTRIM(inviter_profile.display_name), ''),
                    NULLIF(BTRIM(CONCAT_WS(' ', inviter.first_name, inviter.last_name)), ''),
                    inviter.username
                ) AS inviter_display_name,
                inviter_profile.avatar_url
            FROM public.community_group_memberships gm
            INNER JOIN public.community_groups g ON g.id = gm.group_id AND g.is_active = TRUE
            LEFT JOIN public.users inviter ON inviter.id = gm.invited_by_user_id
            LEFT JOIN public.user_profiles inviter_profile ON inviter_profile.user_id = inviter.id
            WHERE gm.user_id = %s AND gm.status = 'invited'
            ORDER BY gm.created_at DESC, gm.id DESC
            LIMIT %s OFFSET %s
            """,
            [user_id, page_size, offset],
        )
        rows = cursor.fetchall()

    invitations = []
    for row in rows:
        inviter = _person_payload(row[7], row[8], row[9], row[10]) if row[7] else None
        invitations.append(
            {
                "id": str(row[0]),
                "group": {
                    "id": str(row[1]),
                    "name": row[2],
                    "description": row[3] or "",
                    "category": row[4],
                    "visibility": row[5],
                },
                "group_id": str(row[1]),
                "group_name": row[2],
                "inviter": inviter,
                "created_at": row[6].isoformat() if row[6] else None,
            }
        )
    return _pagination_payload(total_count, page, page_size, "invitations", invitations)


@transaction.atomic
def respond_group_invitation(user_id, membership_id, action):
    user_id = _parse_uuid(user_id, "user_id")
    membership_id = _parse_uuid(membership_id, "invitation_id")
    if action not in {"accept", "reject"}:
        raise ValueError("عملیات دعوت گروه معتبر نیست.")

    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT gm.group_id, gm.status, g.max_members, g.name
            FROM public.community_group_memberships gm
            INNER JOIN public.community_groups g ON g.id = gm.group_id
            WHERE gm.id = %s AND gm.user_id = %s
            FOR UPDATE OF gm, g
            """,
            [membership_id, user_id],
        )
        row = cursor.fetchone()
        if row is None:
            raise LookupError("دعوت‌نامه موردنظر پیدا نشد.")
        group_id, current_status, max_members, group_name = row
        if current_status != "invited":
            raise ValueError("این دعوت‌نامه قبلاً تعیین تکلیف شده است.")

        if action == "accept":
            cursor.execute(
                "SELECT COUNT(*) FROM public.community_group_memberships WHERE group_id = %s AND status = 'active'",
                [group_id],
            )
            active_count = int(cursor.fetchone()[0] or 0)
            if max_members is not None and active_count >= int(max_members):
                raise ValueError("ظرفیت این گروه تکمیل شده است.")
            new_status = "active"
            responded_at = "CURRENT_TIMESTAMP"
        else:
            new_status = "rejected"
            responded_at = "CURRENT_TIMESTAMP"

        cursor.execute(
            f"""
            UPDATE public.community_group_memberships
            SET status = %s, responded_at = {responded_at}, updated_at = CURRENT_TIMESTAMP
            WHERE id = %s
            RETURNING id
            """,
            [new_status, membership_id],
        )
        updated_id = cursor.fetchone()[0]

    return {"membership_id": str(updated_id), "group_id": str(group_id), "group_name": group_name, "status": new_status}


def get_group_join_requests(user_id, group_id, *, page=1, page_size=DEFAULT_PAGE_SIZE):
    user_id = _parse_uuid(user_id, "user_id")
    group_id = _parse_uuid(group_id, "group_id")
    page, page_size, offset = _parse_pagination(page, page_size)
    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT role
            FROM public.community_group_memberships
            WHERE group_id = %s AND user_id = %s AND status = 'active'
            """,
            [group_id, user_id],
        )
        actor = cursor.fetchone()
        if actor is None or actor[0] not in {"owner", "admin"}:
            raise PermissionError("فقط مالک یا مدیر گروه می‌تواند درخواست‌های عضویت را مشاهده کند.")

        cursor.execute(
            "SELECT COUNT(*) FROM public.community_group_memberships WHERE group_id = %s AND status = 'requested'",
            [group_id],
        )
        total_count = int(cursor.fetchone()[0] or 0)
        cursor.execute(
            """
            SELECT gm.id, u.id, u.username,
                   COALESCE(
                       NULLIF(BTRIM(up.display_name), ''),
                       NULLIF(BTRIM(CONCAT_WS(' ', u.first_name, u.last_name)), ''),
                       u.username
                   ) AS display_name,
                   up.avatar_url, gm.created_at
            FROM public.community_group_memberships gm
            INNER JOIN public.users u ON u.id = gm.user_id
            LEFT JOIN public.user_profiles up ON up.user_id = u.id
            WHERE gm.group_id = %s AND gm.status = 'requested'
            ORDER BY gm.created_at ASC
            LIMIT %s OFFSET %s
            """,
            [group_id, page_size, offset],
        )
        rows = cursor.fetchall()

    requests = []
    for row in rows:
        item = _person_payload(row[1], row[2], row[3], row[4])
        item["membership_id"] = str(row[0])
        item["created_at"] = row[5].isoformat() if row[5] else None
        requests.append(item)
    return _pagination_payload(total_count, page, page_size, "requests", requests)


@transaction.atomic
def respond_group_join_request(user_id, group_id, membership_id, action):
    user_id = _parse_uuid(user_id, "user_id")
    group_id = _parse_uuid(group_id, "group_id")
    membership_id = _parse_uuid(membership_id, "membership_id")
    if action not in {"approve", "reject"}:
        raise ValueError("عملیات درخواست عضویت معتبر نیست.")

    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT role
            FROM public.community_group_memberships
            WHERE group_id = %s AND user_id = %s AND status = 'active'
            FOR UPDATE
            """,
            [group_id, user_id],
        )
        actor = cursor.fetchone()
        if actor is None or actor[0] not in {"owner", "admin"}:
            raise PermissionError("فقط مالک یا مدیر گروه می‌تواند درخواست عضویت را بررسی کند.")

        cursor.execute(
            """
            SELECT gm.user_id, gm.status, g.max_members, g.name
            FROM public.community_group_memberships gm
            INNER JOIN public.community_groups g ON g.id = gm.group_id
            WHERE gm.id = %s AND gm.group_id = %s
            FOR UPDATE OF gm, g
            """,
            [membership_id, group_id],
        )
        row = cursor.fetchone()
        if row is None or row[1] != "requested":
            raise LookupError("درخواست عضویت فعالی پیدا نشد.")
        target_user_id, _, max_members, group_name = row

        if action == "approve":
            cursor.execute(
                "SELECT COUNT(*) FROM public.community_group_memberships WHERE group_id = %s AND status = 'active'",
                [group_id],
            )
            active_count = int(cursor.fetchone()[0] or 0)
            if max_members is not None and active_count >= int(max_members):
                raise ValueError("ظرفیت این گروه تکمیل شده است.")
            new_status = "active"
        else:
            new_status = "rejected"

        cursor.execute(
            """
            UPDATE public.community_group_memberships
            SET status = %s, responded_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
            WHERE id = %s
            RETURNING id
            """,
            [new_status, membership_id],
        )
        updated_id = cursor.fetchone()[0]
        _insert_notification(
            cursor,
            target_user_id,
            "group_join_request_approved" if action == "approve" else "group_join_request_rejected",
            "وضعیت درخواست عضویت گروه",
            f"درخواست عضویت شما در گروه «{group_name}» {'پذیرفته شد' if action == 'approve' else 'رد شد'}.",
            {"group_id": group_id, "membership_id": str(updated_id)},
        )

    return {"membership_id": str(updated_id), "status": new_status}


@transaction.atomic
def update_group(user_id, group_id, data):
    user_id = _parse_uuid(user_id, "user_id")
    group_id = _parse_uuid(group_id, "group_id")
    allowed = {"name", "description", "category", "visibility", "max_members"}
    if not isinstance(data, dict) or not (set(data) & allowed):
        raise ValueError("حداقل یکی از فیلدهای قابل ویرایش گروه را ارسال کنید.")

    updates, params = [], []
    if "name" in data:
        updates.append("name = %s")
        params.append(_clean_text(data["name"], "نام گروه", required=True, max_length=100))
    if "description" in data:
        updates.append("description = %s")
        params.append(_clean_text(data["description"], "توضیحات گروه", max_length=1000))
    if "category" in data:
        category = _clean_text(data["category"], "دسته‌بندی", required=True)
        if category not in GROUP_CATEGORIES:
            raise ValueError("دسته‌بندی گروه معتبر نیست.")
        updates.append("category = %s")
        params.append(category)
    if "visibility" in data:
        visibility = _clean_text(data["visibility"], "سطح دسترسی", required=True)
        if visibility not in GROUP_VISIBILITIES:
            raise ValueError("سطح دسترسی گروه باید public یا private باشد.")
        updates.append("visibility = %s")
        params.append(visibility)
    if "max_members" in data:
        max_members = data["max_members"]
        if max_members in (None, ""):
            parsed_limit = None
        else:
            try:
                parsed_limit = int(max_members)
            except (TypeError, ValueError, OverflowError):
                raise ValueError("حداکثر اعضای گروه باید عدد صحیح باشد.")
            if parsed_limit < 2 or parsed_limit > 500:
                raise ValueError("حداکثر اعضای گروه باید بین ۲ تا ۵۰۰ نفر باشد.")
        updates.append("max_members = %s")
        params.append(parsed_limit)

    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT role
            FROM public.community_group_memberships
            WHERE group_id = %s AND user_id = %s AND status = 'active'
            FOR UPDATE
            """,
            [group_id, user_id],
        )
        actor = cursor.fetchone()
        if actor is None or actor[0] not in {"owner", "admin"}:
            raise PermissionError("فقط مالک یا مدیر گروه اجازه ویرایش آن را دارد.")

        if "max_members" in data and parsed_limit is not None:
            cursor.execute(
                "SELECT COUNT(*) FROM public.community_group_memberships WHERE group_id = %s AND status = 'active'",
                [group_id],
            )
            active_count = int(cursor.fetchone()[0] or 0)
            if parsed_limit < active_count:
                raise ValueError("حداکثر اعضای جدید نمی‌تواند از تعداد اعضای فعلی کمتر باشد.")

        params.extend([group_id])
        cursor.execute(
            "UPDATE public.community_groups SET " + ", ".join(updates) + ", updated_at = CURRENT_TIMESTAMP WHERE id = %s AND is_active = TRUE RETURNING id",
            params,
        )
        row = cursor.fetchone()
        if row is None:
            raise LookupError("گروه موردنظر پیدا نشد.")

    return get_group_detail(user_id, group_id)


# -----------------------------------------------------------------------------
# Group chat messages
# -----------------------------------------------------------------------------


def _ensure_active_group_chat_member(cursor, user_id, group_id):
    """Require the user to be an active member of an active group."""
    cursor.execute(
        """
        SELECT
            g.is_active,
            gm.status
        FROM public.community_groups AS g
        LEFT JOIN public.community_group_memberships AS gm
          ON gm.group_id = g.id
         AND gm.user_id = %s
        WHERE g.id = %s
        LIMIT 1
        """,
        [user_id, group_id],
    )
    row = cursor.fetchone()

    if row is None or not row[0]:
        raise LookupError("گروه موردنظر پیدا نشد یا غیرفعال است.")

    if row[1] != "active":
        raise PermissionError("فقط اعضای فعال گروه می‌توانند گفت‌وگو را مشاهده یا ارسال کنند.")


def assert_active_group_chat_member(user_id, group_id):
    """Public access guard used by the WebSocket consumer."""
    user_id = _parse_uuid(user_id, "user_id")
    group_id = _parse_uuid(group_id, "group_id")

    with connection.cursor() as cursor:
        _ensure_active_group_chat_member(cursor, user_id, group_id)

    return True


def _validate_group_message_body(body):
    if not isinstance(body, str):
        raise ValueError("متن پیام باید رشته باشد.")

    body = body.strip()
    if not body:
        raise ValueError("متن پیام نمی‌تواند خالی باشد.")
    if len(body) > 2000:
        raise ValueError("متن پیام حداکثر می‌تواند ۲۰۰۰ نویسه باشد.")

    return body


def _serialize_group_message(row, current_user_id):
    (
        message_id,
        group_id,
        sender_id,
        username,
        display_name,
        avatar_url,
        body,
        created_at,
        updated_at,
        deleted_at,
    ) = row

    is_deleted = deleted_at is not None
    return {
        "id": str(message_id),
        "group_id": str(group_id),
        "sender": {
            "id": str(sender_id),
            "username": username,
            "display_name": display_name,
            "avatar_url": avatar_url,
        },
        "body": "این پیام حذف شده است." if is_deleted else body,
        "is_mine": str(sender_id) == str(current_user_id),
        "is_deleted": is_deleted,
        "created_at": created_at.isoformat() if created_at else None,
        "updated_at": updated_at.isoformat() if updated_at else None,
    }


GROUP_MESSAGE_SELECT_SQL = """
    SELECT
        gm.id,
        gm.group_id,
        gm.sender_id,
        u.username,
        COALESCE(
            NULLIF(BTRIM(up.display_name), ''),
            NULLIF(BTRIM(CONCAT_WS(' ', u.first_name, u.last_name)), ''),
            u.username
        ) AS display_name,
        up.avatar_url,
        gm.body,
        gm.created_at,
        gm.updated_at,
        gm.deleted_at
    FROM public.community_group_messages AS gm
    INNER JOIN public.users AS u
        ON u.id = gm.sender_id
    LEFT JOIN public.user_profiles AS up
        ON up.user_id = u.id
"""


def _schedule_group_chat_event(group_id, payload):
    """Publish only after the database transaction has committed."""
    from realtime.events import publish_group_chat_event

    transaction.on_commit(
        lambda saved_payload=payload: publish_group_chat_event(
            group_id,
            saved_payload,
        )
    )


@transaction.atomic
def get_group_messages(user_id, group_id, *, page=1, page_size=30):
    user_id = _parse_uuid(user_id, "user_id")
    group_id = _parse_uuid(group_id, "group_id")
    page, page_size, offset = _parse_pagination(page, page_size)

    with connection.cursor() as cursor:
        _ensure_active_group_chat_member(cursor, user_id, group_id)

        cursor.execute(
            """
            UPDATE public.community_group_memberships
            SET last_read_at = CURRENT_TIMESTAMP
            WHERE group_id = %s
              AND user_id = %s
              AND status = 'active'
            """,
            [group_id, user_id],
        )

        cursor.execute(
            """
            SELECT COUNT(*)
            FROM public.community_group_messages
            WHERE group_id = %s
              AND deleted_at IS NULL
            """,
            [group_id],
        )
        total_count = int(cursor.fetchone()[0] or 0)

        cursor.execute(
            GROUP_MESSAGE_SELECT_SQL
            + """
            WHERE gm.group_id = %s
              AND gm.deleted_at IS NULL
            ORDER BY gm.created_at DESC, gm.id DESC
            LIMIT %s OFFSET %s
            """,
            [group_id, page_size, offset],
        )
        rows = cursor.fetchall()

    return _pagination_payload(
        total_count,
        page,
        page_size,
        "messages",
        [_serialize_group_message(row, user_id) for row in rows],
    ) | {"group_id": group_id}


@transaction.atomic
def create_group_message(user_id, group_id, body):
    user_id = _parse_uuid(user_id, "user_id")
    group_id = _parse_uuid(group_id, "group_id")
    body = _validate_group_message_body(body)

    with connection.cursor() as cursor:
        _ensure_active_group_chat_member(cursor, user_id, group_id)

        cursor.execute(
            """
            INSERT INTO public.community_group_messages (
                group_id,
                sender_id,
                body
            )
            VALUES (%s, %s, %s)
            RETURNING id
            """,
            [group_id, user_id, body],
        )
        message_id = cursor.fetchone()[0]

        cursor.execute(
            """
            UPDATE public.community_group_memberships
            SET last_read_at = CURRENT_TIMESTAMP
            WHERE group_id = %s
              AND user_id = %s
              AND status = 'active'
            """,
            [group_id, user_id],
        )

        cursor.execute(
            GROUP_MESSAGE_SELECT_SQL + "WHERE gm.id = %s AND gm.group_id = %s",
            [message_id, group_id],
        )
        row = cursor.fetchone()

    message = _serialize_group_message(row, user_id)
    _schedule_group_chat_event(
        group_id,
        {
            "type": "message.created",
            "group_id": group_id,
            "chat_message": message,
        },
    )
    return message


@transaction.atomic
def update_group_message(user_id, group_id, message_id, body):
    user_id = _parse_uuid(user_id, "user_id")
    group_id = _parse_uuid(group_id, "group_id")
    message_id = _parse_uuid(message_id, "message_id")
    body = _validate_group_message_body(body)

    with connection.cursor() as cursor:
        _ensure_active_group_chat_member(cursor, user_id, group_id)

        cursor.execute(
            """
            UPDATE public.community_group_messages
            SET body = %s,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = %s
              AND group_id = %s
              AND sender_id = %s
              AND deleted_at IS NULL
            RETURNING id
            """,
            [body, message_id, group_id, user_id],
        )
        updated = cursor.fetchone()
        if updated is None:
            raise LookupError("پیام پیدا نشد یا اجازه ویرایش آن را ندارید.")

        cursor.execute(
            GROUP_MESSAGE_SELECT_SQL + "WHERE gm.id = %s AND gm.group_id = %s",
            [message_id, group_id],
        )
        row = cursor.fetchone()

    message = _serialize_group_message(row, user_id)
    _schedule_group_chat_event(
        group_id,
        {
            "type": "message.updated",
            "group_id": group_id,
            "chat_message": message,
        },
    )
    return message


@transaction.atomic
def delete_group_message(user_id, group_id, message_id):
    user_id = _parse_uuid(user_id, "user_id")
    group_id = _parse_uuid(group_id, "group_id")
    message_id = _parse_uuid(message_id, "message_id")

    with connection.cursor() as cursor:
        _ensure_active_group_chat_member(cursor, user_id, group_id)

        cursor.execute(
            """
            UPDATE public.community_group_messages
            SET deleted_at = CURRENT_TIMESTAMP,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = %s
              AND group_id = %s
              AND sender_id = %s
              AND deleted_at IS NULL
            RETURNING id
            """,
            [message_id, group_id, user_id],
        )
        deleted = cursor.fetchone()
        if deleted is None:
            raise LookupError("پیام پیدا نشد یا اجازه حذف آن را ندارید.")

        cursor.execute(
            GROUP_MESSAGE_SELECT_SQL + "WHERE gm.id = %s AND gm.group_id = %s",
            [message_id, group_id],
        )
        row = cursor.fetchone()

    message = _serialize_group_message(row, user_id)
    _schedule_group_chat_event(
        group_id,
        {
            "type": "message.deleted",
            "group_id": group_id,
            "message_id": str(message_id),
            "chat_message": message,
        },
    )
    return {"id": str(message_id), "is_deleted": True}
