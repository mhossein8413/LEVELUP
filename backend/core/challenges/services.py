from datetime import datetime, timezone as datetime_timezone
from math import ceil
from uuid import UUID
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from django.db import connection, transaction
from django.utils import timezone


ALLOWED_VISIBILITIES = {
    "public",
    "private",
    "invite_only",
}

ALLOWED_DIFFICULTIES = {
    "easy",
    "medium",
    "advanced",
    "challenging",
}

ALLOWED_COMPETITION_MODES = {
    "individual",
}

ALLOWED_SORTS = {
    "newest": "c.created_at DESC, c.id DESC",
    "starts_soonest": "c.start_at ASC, c.created_at DESC",
    "most_participants": "participants_count DESC, c.created_at DESC",
    "reward_highest": "c.reward_xp DESC, c.created_at DESC",
}

POSTGRES_INTEGER_MAX = 2147483647


def _parse_uuid(value, field_name):
    try:
        return str(UUID(str(value)))
    except (ValueError, TypeError, AttributeError):
        raise ValueError(
            f"{field_name} باید یک UUID معتبر باشد."
        )


def _parse_integer(
    value,
    field_name,
    minimum=0,
    maximum=POSTGRES_INTEGER_MAX,
):
    if isinstance(value, bool):
        raise ValueError(
            f"مقدار {field_name} معتبر نیست."
        )

    try:
        parsed_value = int(value)
    except (TypeError, ValueError, OverflowError):
        raise ValueError(
            f"مقدار {field_name} باید عدد صحیح باشد."
        )

    if isinstance(value, float) and not value.is_integer():
        raise ValueError(
            f"مقدار {field_name} باید عدد صحیح باشد."
        )

    if parsed_value < minimum or parsed_value > maximum:
        raise ValueError(
            f"مقدار {field_name} خارج از محدوده مجاز است."
        )

    return parsed_value


def _get_user_timezone(user_id):
    """
    Return the timezone configured in the user's profile.
    Fall back to UTC only if the profile does not exist.
    """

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
        return ZoneInfo(timezone_name)
    except ZoneInfoNotFoundError:
        raise ValueError(
            "منطقه زمانی ثبت‌شده در پروفایل کاربر معتبر نیست."
        )


def _parse_datetime(value, field_name, user_timezone):
    """
    Parse an ISO datetime.

    Naive datetimes are interpreted in the user's profile timezone.
    Aware datetimes keep their supplied timezone offset.
    All returned values are normalized to UTC.
    """

    if value is None or value == "":
        raise ValueError(
            f"فیلد {field_name} الزامی است."
        )

    try:
        if isinstance(value, datetime):
            parsed_datetime = value
        else:
            value = str(value).strip()

            if value.endswith("Z"):
                value = value[:-1] + "+00:00"

            parsed_datetime = datetime.fromisoformat(value)

    except (ValueError, TypeError):
        raise ValueError(
            f"فرمت {field_name} معتبر نیست. "
            "از فرمت ISO 8601 استفاده کنید."
        )

    if (
        parsed_datetime.tzinfo is None
        or parsed_datetime.utcoffset() is None
    ):
        parsed_datetime = parsed_datetime.replace(
            tzinfo=user_timezone
        )

    return parsed_datetime.astimezone(
        datetime_timezone.utc
    )


def _serialize_datetime(value):
    return value.isoformat() if value else None


CHALLENGE_SELECT_SQL = """
    SELECT
        c.id,
        c.title,
        c.description,
        c.visibility,
        c.competition_mode,
        c.difficulty_level,
        c.reward_xp,
        c.start_at,
        c.end_at,
        c.join_deadline,
        c.max_participants,
        c.status,
        c.created_at,

        ac.id AS category_id,
        ac.name AS category_name,
        ac.icon AS category_icon,

        c.creator_id,

        COALESCE(
            NULLIF(BTRIM(up.display_name), ''),
            NULLIF(
                BTRIM(CONCAT_WS(' ', u.first_name, u.last_name)),
                ''
            ),
            u.username
        ) AS creator_display_name,

        up.avatar_url,

        (
            SELECT COUNT(*)::INTEGER
            FROM public.challenge_participants AS cp
            WHERE cp.challenge_id = c.id
              AND cp.status IN ('active', 'completed')
        ) AS participants_count,

        EXISTS (
            SELECT 1
            FROM public.challenge_participants AS cp
            WHERE cp.challenge_id = c.id
              AND cp.user_id = %s
              AND cp.status IN ('active', 'completed')
        ) AS is_joined,

        GREATEST(
            CEIL(
                EXTRACT(EPOCH FROM (c.end_at - c.start_at))
                / 86400.0
            )::INTEGER,
            1
        ) AS duration_days

    FROM public.challenges AS c

    INNER JOIN public.activity_categories AS ac
        ON ac.id = c.category_id

    INNER JOIN public.users AS u
        ON u.id = c.creator_id

    LEFT JOIN public.user_profiles AS up
        ON up.user_id = u.id
"""


def _build_challenge_response(row):
    (
        challenge_id,
        title,
        description,
        visibility,
        competition_mode,
        difficulty_level,
        reward_xp,
        start_at,
        end_at,
        join_deadline,
        max_participants,
        challenge_status,
        created_at,
        category_id,
        category_name,
        category_icon,
        creator_id,
        creator_display_name,
        creator_avatar_url,
        participants_count,
        is_joined,
        duration_days,
    ) = row

    participants_count = int(participants_count or 0)

    is_full = (
        max_participants is not None
        and participants_count >= max_participants
    )

    remaining_slots = (
        max(max_participants - participants_count, 0)
        if max_participants is not None
        else None
    )

    can_join = (
        challenge_status == "open"
        and not is_joined
        and not is_full
        and join_deadline > timezone.now()
    )

    return {
        "id": str(challenge_id),
        "title": title,
        "description": description,
        "visibility": visibility,
        "competition_mode": competition_mode,
        "difficulty_level": difficulty_level,
        "reward_xp": reward_xp,
        "start_at": _serialize_datetime(start_at),
        "end_at": _serialize_datetime(end_at),
        "join_deadline": _serialize_datetime(join_deadline),
        "max_participants": max_participants,
        "status": challenge_status,
        "created_at": _serialize_datetime(created_at),

        "category_id": str(category_id),
        "category": {
            "id": str(category_id),
            "name": category_name,
            "icon": category_icon,
        },

        "creator": {
            "id": str(creator_id),
            "display_name": creator_display_name,
            "avatar_url": creator_avatar_url,
        },

        "participants_count": participants_count,
        "is_joined": is_joined,
        "is_full": is_full,
        "remaining_slots": remaining_slots,
        "can_join": can_join,
        "duration_days": duration_days,
    }


def _get_challenge_by_id(
    cursor,
    challenge_id,
    user_id,
):
    cursor.execute(
        CHALLENGE_SELECT_SQL + """
            WHERE c.id = %s
        """,
        [
            user_id,
            challenge_id,
        ],
    )

    row = cursor.fetchone()

    if row is None:
        return None

    return _build_challenge_response(row)


def create_challenge(*, creator_id, data):
    """
    Create a challenge and automatically register its creator
    as the first active participant.
    """

    creator_id = _parse_uuid(
        creator_id,
        "creator_id",
    )

    title = str(data.get("title", "")).strip()

    if not title:
        raise ValueError(
            "عنوان چالش الزامی است."
        )

    if len(title) > 200:
        raise ValueError(
            "عنوان چالش نباید بیشتر از ۲۰۰ کاراکتر باشد."
        )

    description = data.get("description") or ""
    description = str(description).strip()

    category_id = _parse_uuid(
        data.get("category_id"),
        "category_id",
    )

    visibility = data.get(
        "visibility",
        "public",
    )

    if visibility not in ALLOWED_VISIBILITIES:
        raise ValueError(
            "نوع نمایش چالش معتبر نیست."
        )

    competition_mode = data.get(
        "competition_mode",
        "individual",
    )

    if competition_mode not in ALLOWED_COMPETITION_MODES:
        raise ValueError(
            "در حال حاضر فقط چالش انفرادی پشتیبانی می‌شود."
        )

    difficulty_level = data.get(
        "difficulty_level",
        "medium",
    )

    if difficulty_level not in ALLOWED_DIFFICULTIES:
        raise ValueError(
            "سطح دشواری چالش معتبر نیست."
        )

    reward_xp = _parse_integer(
        data.get("reward_xp", 0),
        "reward_xp",
    )

    max_participants = data.get("max_participants")

    if max_participants in (None, ""):
        max_participants = None
    else:
        max_participants = _parse_integer(
            max_participants,
            "max_participants",
            minimum=1,
        )

    user_timezone = _get_user_timezone(creator_id)

    start_at = _parse_datetime(
        data.get("start_at"),
        "start_at",
        user_timezone,
    )

    end_at = _parse_datetime(
        data.get("end_at"),
        "end_at",
        user_timezone,
    )

    join_deadline = _parse_datetime(
        data.get("join_deadline"),
        "join_deadline",
        user_timezone,
    )

    now = timezone.now().astimezone(
        datetime_timezone.utc
    )

    if start_at <= now:
        raise ValueError(
            "زمان شروع چالش باید در آینده باشد."
        )

    if join_deadline <= now:
        raise ValueError(
            "مهلت پیوستن به چالش باید در آینده باشد."
        )

    if end_at <= start_at:
        raise ValueError(
            "زمان پایان چالش باید بعد از زمان شروع باشد."
        )

    if join_deadline > start_at:
        raise ValueError(
            "مهلت پیوستن باید قبل یا برابر زمان شروع چالش باشد."
        )

    with transaction.atomic():
        with connection.cursor() as cursor:

            # Validate that the selected category is active.
            cursor.execute(
                """
                SELECT id
                FROM public.activity_categories
                WHERE id = %s
                  AND is_active = TRUE
                """,
                [category_id],
            )

            category = cursor.fetchone()

            if category is None:
                raise ValueError(
                    "دسته‌بندی انتخاب‌شده وجود ندارد یا غیرفعال است."
                )

            # Create challenge.
            cursor.execute(
                """
                INSERT INTO public.challenges (
                    creator_id,
                    category_id,
                    title,
                    description,
                    visibility,
                    competition_mode,
                    difficulty_level,
                    reward_xp,
                    start_at,
                    end_at,
                    join_deadline,
                    max_participants,
                    status,
                    scoring_version
                )
                VALUES (
                    %s, %s, %s, %s, %s, %s, %s,
                    %s, %s, %s, %s, %s, 'open', 'v1'
                )
                RETURNING id
                """,
                [
                    creator_id,
                    category_id,
                    title,
                    description,
                    visibility,
                    competition_mode,
                    difficulty_level,
                    reward_xp,
                    start_at,
                    end_at,
                    join_deadline,
                    max_participants,
                ],
            )

            challenge_id = cursor.fetchone()[0]

            # The creator is automatically the first participant.
            # This also allows the creator to use challenge chat.
            cursor.execute(
                """
                INSERT INTO public.challenge_participants (
                    challenge_id,
                    user_id,
                    status,
                    joined_at
                )
                VALUES (
                    %s,
                    %s,
                    'active',
                    CURRENT_TIMESTAMP
                )
                """,
                [
                    challenge_id,
                    creator_id,
                ],
            )

            challenge = _get_challenge_by_id(
                cursor=cursor,
                challenge_id=challenge_id,
                user_id=creator_id,
            )

    return challenge


def get_public_challenges(
    *,
    user_id,
    search=None,
    category_id=None,
    difficulty_level=None,
    duration_days=None,
    sort="newest",
    page=1,
    page_size=12,
):
    """
    Retrieve public open/active challenges with filters and pagination.
    """

    user_id = _parse_uuid(
        user_id,
        "user_id",
    )

    page = _parse_integer(
        page,
        "page",
        minimum=1,
    )

    page_size = _parse_integer(
        page_size,
        "page_size",
        minimum=1,
        maximum=50,
    )

    if search is not None:
        search = str(search).strip()

        if len(search) > 100:
            raise ValueError(
                "عبارت جست‌وجو نباید بیشتر از ۱۰۰ کاراکتر باشد."
            )

        if not search:
            search = None

    if category_id:
        category_id = _parse_uuid(
            category_id,
            "category_id",
        )

    if difficulty_level:
        if difficulty_level not in ALLOWED_DIFFICULTIES:
            raise ValueError(
                "فیلتر سطح دشواری معتبر نیست."
            )

    if duration_days not in (None, ""):
        duration_days = _parse_integer(
            duration_days,
            "duration_days",
            minimum=1,
        )
    else:
        duration_days = None

    if sort not in ALLOWED_SORTS:
        raise ValueError(
            "ترتیب نمایش چالش‌ها معتبر نیست."
        )

    where_clauses = [
        "c.visibility = 'public'",
        "c.status IN ('open', 'active')",
    ]

    query_params = []

    if search:
        where_clauses.append(
            """
            (
                c.title ILIKE %s
                OR COALESCE(c.description, '') ILIKE %s
            )
            """
        )

        search_pattern = f"%{search}%"

        query_params.extend(
            [
                search_pattern,
                search_pattern,
            ]
        )

    if category_id:
        where_clauses.append(
            "c.category_id = %s"
        )

        query_params.append(category_id)

    if difficulty_level:
        where_clauses.append(
            "c.difficulty_level = %s"
        )

        query_params.append(difficulty_level)

    if duration_days is not None:
        where_clauses.append(
            """
            GREATEST(
                CEIL(
                    EXTRACT(EPOCH FROM (c.end_at - c.start_at))
                    / 86400.0
                )::INTEGER,
                1
            ) = %s
            """
        )

        query_params.append(duration_days)

    where_sql = " AND ".join(where_clauses)

    offset = (page - 1) * page_size

    with connection.cursor() as cursor:

        _sync_challenge_status(cursor)

        # Total matching challenges.
        cursor.execute(
            f"""
            SELECT COUNT(*)
            FROM public.challenges AS c
            WHERE {where_sql}
            """,
            query_params,
        )

        total_count = int(cursor.fetchone()[0] or 0)

        # Retrieve the current page.
        cursor.execute(
            CHALLENGE_SELECT_SQL
            + f"""
                WHERE {where_sql}
                ORDER BY {ALLOWED_SORTS[sort]}
                LIMIT %s
                OFFSET %s
            """,
            [
                user_id,
                *query_params,
                page_size,
                offset,
            ],
        )

        rows = cursor.fetchall()

    challenges = [
        _build_challenge_response(row)
        for row in rows
    ]

    total_pages = ceil(total_count / page_size) if total_count else 0

    return {
        "count": total_count,
        "page": page,
        "page_size": page_size,
        "total_pages": total_pages,
        "next_page": (
            page + 1
            if page < total_pages
            else None
        ),
        "previous_page": (
            page - 1
            if page > 1
            else None
        ),
        "challenges": challenges,
    }

def get_my_challenges(
    *,
    user_id,
    challenge_status=None,
    page=1,
    page_size=12,
):
    """
    Retrieve challenges created by or associated with the user.
    Includes active, completed, invited and left participation records.
    """

    user_id = _parse_uuid(user_id, "user_id")

    page = _parse_integer(
        page,
        "page",
        minimum=1,
    )

    page_size = _parse_integer(
        page_size,
        "page_size",
        minimum=1,
        maximum=50,
    )

    allowed_statuses = {
        "draft",
        "open",
        "active",
        "completed",
        "cancelled",
    }

    where_clauses = [
        """
        (
            c.creator_id = %s
            OR EXISTS (
                SELECT 1
                FROM public.challenge_participants AS mine
                WHERE mine.challenge_id = c.id
                  AND mine.user_id = %s
            )
        )
        """
    ]

    where_params = [
        user_id,
        user_id,
    ]

    if challenge_status and challenge_status != "all":
        if challenge_status not in allowed_statuses:
            raise ValueError(
                "فیلتر وضعیت چالش معتبر نیست."
            )

        where_clauses.append(
            "c.status = %s"
        )

        where_params.append(challenge_status)

    where_sql = " AND ".join(where_clauses)

    offset = (page - 1) * page_size

    with connection.cursor() as cursor:

        _sync_challenge_status(cursor)

        cursor.execute(
            f"""
            SELECT COUNT(*)
            FROM public.challenges AS c
            WHERE {where_sql}
            """,
            where_params,
        )

        total_count = int(cursor.fetchone()[0] or 0)

        cursor.execute(
            CHALLENGE_SELECT_SQL
            + f"""
                WHERE {where_sql}
                ORDER BY
                    CASE c.status
                        WHEN 'active' THEN 1
                        WHEN 'open' THEN 2
                        WHEN 'completed' THEN 3
                        WHEN 'draft' THEN 4
                        ELSE 5
                    END,
                    c.created_at DESC
                LIMIT %s
                OFFSET %s
            """,
            [
                user_id,
                *where_params,
                page_size,
                offset,
            ],
        )

        rows = cursor.fetchall()

        challenges = []

        for row in rows:

            challenge = _build_challenge_response(row)

            cursor.execute(
                """
                SELECT
                    status,
                    joined_at,
                    completed_at
                FROM public.challenge_participants
                WHERE challenge_id = %s
                  AND user_id = %s
                """,
                [
                    row[0],
                    user_id,
                ],
            )

            participant = cursor.fetchone()

            progress = _get_participant_progress(
            cursor,
            challenge_id=row[0],
            user_id=user_id,)

            if progress:
                challenge.update(progress)

            if participant:
                challenge["participant_status"] = participant[0]
                challenge["joined_at"] = _serialize_datetime(
                    participant[1]
                )
                challenge["completed_at"] = _serialize_datetime(
                    participant[2]
                )
            else:
                # The user may be the creator of an older challenge
                # that has no participant record.
                challenge["participant_status"] = None
                challenge["joined_at"] = None
                challenge["completed_at"] = None

            # Calculate join permission consistently with
            # get_challenge_detail and join_challenge.
            participant_status = challenge["participant_status"]

            is_creator = (
                str(challenge["creator"]["id"]) == user_id
            )

            is_joined = participant_status in (
                "active",
                "completed",
            )

            can_join_visibility = (
                (
                    challenge["visibility"] == "public"
                    and participant_status in (
                        None,
                        "invited",
                        "left",
                    )
                )
                or (
                    challenge["visibility"] == "invite_only"
                    and participant_status == "invited"
                )
            )

            start_at = datetime.fromisoformat(
                challenge["start_at"]
            )

            join_deadline = datetime.fromisoformat(
                challenge["join_deadline"]
            )

            challenge["can_join"] = (
                not is_creator
                and can_join_visibility
                and challenge["status"] == "open"
                and not is_joined
                and participant_status != "disqualified"
                and not challenge["is_full"]
                and start_at > timezone.now()
                and join_deadline > timezone.now()
            )

            challenges.append(challenge)

    total_pages = (
        ceil(total_count / page_size)
        if total_count
        else 0
    )

    return {
        "count": total_count,
        "page": page,
        "page_size": page_size,
        "total_pages": total_pages,
        "next_page": (
            page + 1
            if page < total_pages
            else None
        ),
        "previous_page": (
            page - 1
            if page > 1
            else None
        ),
        "challenges": challenges,
    }


def get_challenge_detail(*, user_id, challenge_id):
    """
    Retrieve challenge details and the authenticated user's progress.
    """

    user_id = _parse_uuid(user_id, "user_id")
    challenge_id = _parse_uuid(challenge_id, "challenge_id")

    with connection.cursor() as cursor:

        _sync_challenge_status(
            cursor,
            challenge_id=challenge_id,
        )

        challenge = _get_challenge_by_id(
            cursor=cursor,
            challenge_id=challenge_id,
            user_id=user_id,
        )

        if challenge is None:
            return None

        cursor.execute(
            """
            SELECT
                status,
                joined_at,
                completed_at
            FROM public.challenge_participants
            WHERE challenge_id = %s
              AND user_id = %s
            """,
            [
                challenge_id,
                user_id,
            ],
        )

        participant = cursor.fetchone()

        participant_status = (
            participant[0]
            if participant
            else None
        )

        is_creator = (
            str(challenge["creator"]["id"]) == user_id
        )

        # Private and invite-only challenges must not be
        # visible to unrelated users.
        if (
            challenge["visibility"] != "public"
            and not is_creator
            and participant is None
        ):
            return None

        progress = _get_participant_progress(
            cursor,
            challenge_id=challenge_id,
            user_id=user_id,
        )

    now = timezone.now()

    start_at = datetime.fromisoformat(
        challenge["start_at"]
    )

    join_deadline = datetime.fromisoformat(
        challenge["join_deadline"]
    )

    is_joined = participant_status in (
        "active",
        "completed",
    )

    challenge["is_creator"] = is_creator
    challenge["participant_status"] = participant_status

    challenge["joined_at"] = (
        _serialize_datetime(participant[1])
        if participant
        else None
    )

    challenge["completed_at"] = (
        _serialize_datetime(participant[2])
        if participant
        else None
    )

    can_join_visibility = (
        challenge["visibility"] == "public"
        or (
            challenge["visibility"] == "invite_only"
            and participant_status == "invited"
        )
    )

    challenge["can_join"] = (
        can_join_visibility
        and challenge["status"] == "open"
        and not is_joined
        and not challenge["is_full"]
        and start_at > now
        and join_deadline > now
    )

    challenge["can_leave"] = (
        not is_creator
        and participant_status == "active"
        and challenge["status"] == "open"
        and start_at > now
    )

    if progress:
        challenge.update(progress)

    else:
        challenge.update(
            {
                "progress_percent": None,
                "current_day": None,
                "completed_days": 0,
                "activity_count": 0,
                "score": 0,
                "completed_day_numbers": [],
                "current_day_activity_count": 0,
                "today_status_label": None,
                "remaining_days": None,
                "last_activity_at": None,
                "is_completed": False,
            }
        )

    return challenge


def join_challenge(*, user_id, challenge_id):
    """
    Join a public challenge, or accept an existing invitation
    to an invite-only challenge.

    The challenge row is locked to protect participant capacity
    from concurrent join requests.
    """

    user_id = _parse_uuid(user_id, "user_id")
    challenge_id = _parse_uuid(challenge_id, "challenge_id")

    with transaction.atomic():

        with connection.cursor() as cursor:
            _sync_challenge_status(
            cursor,
            challenge_id=challenge_id,)

            cursor.execute(
                """
                SELECT
                    id,
                    visibility,
                    status,
                    start_at,
                    join_deadline,
                    max_participants
                FROM public.challenges
                WHERE id = %s
                FOR UPDATE
                """,
                [challenge_id],
            )

            challenge_row = cursor.fetchone()

            if challenge_row is None:
                return None

            (
                _,
                visibility,
                challenge_status,
                start_at,
                join_deadline,
                max_participants,
            ) = challenge_row

            now = timezone.now()

            if visibility == "private":
                raise ValueError(
                    "امکان پیوستن عمومی به چالش خصوصی وجود ندارد."
                )

            if challenge_status != "open":
                raise ValueError(
                    "این چالش در حال حاضر امکان پذیرش شرکت‌کننده جدید ندارد."
                )

            if start_at <= now:
                raise ValueError(
                    "زمان شروع چالش گذشته است."
                )

            if join_deadline <= now:
                raise ValueError(
                    "مهلت پیوستن به این چالش به پایان رسیده است."
                )

            # Lock the existing participant record, if any.
            cursor.execute(
                """
                SELECT
                    id,
                    status
                FROM public.challenge_participants
                WHERE challenge_id = %s
                  AND user_id = %s
                FOR UPDATE
                """,
                [
                    challenge_id,
                    user_id,
                ],
            )

            participant = cursor.fetchone()

            participant_id = (
                participant[0]
                if participant
                else None
            )

            participant_status = (
                participant[1]
                if participant
                else None
            )

            if participant_status in ("active", "completed"):
                raise ValueError(
                    "شما قبلاً عضو این چالش شده‌اید."
                )

            if participant_status == "disqualified":
                raise ValueError(
                    "امکان پیوستن مجدد به این چالش برای شما وجود ندارد."
                )

            # Invite-only challenges require an invitation.
            if (
                visibility == "invite_only"
                and participant_status != "invited"
            ):
                raise ValueError(
                    "برای پیوستن به این چالش باید دعوت‌نامه داشته باشید."
                )

            # Count active/completed participants while the challenge row
            # is locked. Other join requests for this challenge must wait.
            cursor.execute(
                """
                SELECT COUNT(*)
                FROM public.challenge_participants
                WHERE challenge_id = %s
                  AND status IN ('active', 'completed')
                """,
                [challenge_id],
            )

            participants_count = int(
                cursor.fetchone()[0] or 0
            )

            if (
                max_participants is not None
                and participants_count >= max_participants
            ):
                raise ValueError(
                    "ظرفیت این چالش تکمیل شده است."
                )

            if participant_id:

                # Rejoin a left challenge or accept an invitation.
                cursor.execute(
                    """
                    UPDATE public.challenge_participants
                    SET
                        status = 'active',
                        joined_at = CURRENT_TIMESTAMP,
                        left_at = NULL,
                        completed_at = NULL
                    WHERE id = %s
                    """,
                    [participant_id],
                )

            else:

                cursor.execute(
                    """
                    INSERT INTO public.challenge_participants (
                        challenge_id,
                        user_id,
                        status,
                        joined_at
                    )
                    VALUES (
                        %s,
                        %s,
                        'active',
                        CURRENT_TIMESTAMP
                    )
                    """,
                    [
                        challenge_id,
                        user_id,
                    ],
                )

            challenge = _get_challenge_by_id(
                cursor=cursor,
                challenge_id=challenge_id,
                user_id=user_id,
            )

    challenge["participant_status"] = "active"
    challenge["can_leave"] = (
        challenge["status"] == "open"
        and datetime.fromisoformat(
            challenge["start_at"]
        ) > timezone.now()
    )

    return challenge


def leave_challenge(*, user_id, challenge_id):
    """
    Leave a challenge before its start time.

    The participation record is retained with status='left'
    so that the user can rejoin before the deadline.

    Challenge creators cannot leave their own challenges.
    """

    user_id = _parse_uuid(user_id, "user_id")
    challenge_id = _parse_uuid(challenge_id, "challenge_id")

    with transaction.atomic():

        with connection.cursor() as cursor:

            _sync_challenge_status(
            cursor,
            challenge_id=challenge_id,)

            # Lock challenge row.
            cursor.execute(
                """
                SELECT
                    id,
                    status,
                    start_at,
                    creator_id
                FROM public.challenges
                WHERE id = %s
                FOR UPDATE
                """,
                [challenge_id],
            )

            challenge_row = cursor.fetchone()

            if challenge_row is None:
                return None

            (
                _,
                challenge_status,
                start_at,
                creator_id,
            ) = challenge_row

            # Challenge creator cannot leave their own challenge.
            if str(creator_id) == user_id:
                raise ValueError(
                    "سازنده چالش نمی‌تواند از چالش خودش خارج شود."
                )

            # Leaving is only allowed before the challenge starts.
            if (
                challenge_status != "open"
                or start_at <= timezone.now()
            ):
                raise ValueError(
                    "خروج از چالش فقط پیش از شروع آن امکان‌پذیر است."
                )

            # Lock participant row.
            cursor.execute(
                """
                SELECT
                    id,
                    status
                FROM public.challenge_participants
                WHERE challenge_id = %s
                  AND user_id = %s
                FOR UPDATE
                """,
                [
                    challenge_id,
                    user_id,
                ],
            )

            participant = cursor.fetchone()

            if (
                participant is None
                or participant[1] != "active"
            ):
                raise ValueError(
                    "شما در حال حاضر عضو فعال این چالش نیستید."
                )

            # Change participant status to left.
            # The record is retained to allow rejoining later.
            cursor.execute(
                """
                UPDATE public.challenge_participants
                SET
                    status = 'left',
                    left_at = CURRENT_TIMESTAMP,
                    completed_at = NULL
                WHERE id = %s
                """,
                [participant[0]],
            )

            challenge = _get_challenge_by_id(
                cursor=cursor,
                challenge_id=challenge_id,
                user_id=user_id,
            )

    challenge["participant_status"] = "left"
    challenge["can_leave"] = False

    return challenge

def _sync_challenge_status(cursor, challenge_id=None):
    """
    Synchronize challenge lifecycle status with its timeline.

    open -> active   when start_at is reached
    open/active -> completed when end_at is reached
    """

    query = """
        UPDATE public.challenges
        SET status = CASE
            WHEN end_at <= CURRENT_TIMESTAMP
                THEN 'completed'
            ELSE 'active'
        END
        WHERE status IN ('open', 'active')
          AND (
                end_at <= CURRENT_TIMESTAMP
                OR (
                    start_at <= CURRENT_TIMESTAMP
                    AND end_at > CURRENT_TIMESTAMP
                )
          )
    """

    params = []

    if challenge_id is not None:
        query += " AND id = %s"
        params.append(challenge_id)

    cursor.execute(query, params)


def _calculate_challenge_progress_fields(
    *,
    start_at,
    end_at,
    challenge_status,
    duration_days,
    completed_days,
    activity_count,
    current_day_activity_count,
    completed_day_numbers,
    last_activity_at,
    participant_status,
):
    """
    Convert the activity aggregates into API progress fields.

    A challenge day is a 24-hour period starting at challenge.start_at.
    """

    now = timezone.now()

    if now < start_at:
        current_day = 0
    else:
        elapsed_seconds = (now - start_at).total_seconds()

        current_day = min(
            int(elapsed_seconds // 86400) + 1,
            duration_days,
        )

    completed_days = min(
        int(completed_days or 0),
        duration_days,
    )

    activity_count = int(activity_count or 0)
    current_day_activity_count = int(
        current_day_activity_count or 0
    )

    progress_percent = round(
        (completed_days / duration_days) * 100,
        2,
    ) if duration_days else 0

    if now < start_at:
        today_status_label = "چالش هنوز شروع نشده است."

    elif now >= end_at or challenge_status == "completed":
        today_status_label = "چالش به پایان رسیده است."

    elif current_day_activity_count > 0:
        today_status_label = "فعالیت این روز ثبت شده است."

    else:
        today_status_label = "هنوز فعالیتی برای این روز ثبت نشده است."

    is_completed = (
        challenge_status == "completed"
        and completed_days >= duration_days
    )

    return {
        "participant_status": participant_status,
        "duration_days": duration_days,
        "current_day": current_day,
        "completed_days": completed_days,
        "progress_percent": min(progress_percent, 100),
        "activity_count": activity_count,
        "score": completed_days,
        "completed_day_numbers": (
            [int(day) for day in completed_day_numbers]
            if completed_day_numbers
            else []
        ),
        "current_day_activity_count": current_day_activity_count,
        "today_status_label": today_status_label,
        "remaining_days": max(duration_days - current_day, 0),
        "last_activity_at": (
            last_activity_at.isoformat()
            if last_activity_at
            else None
        ),
        "is_completed": is_completed,
    }


def _get_participant_progress(
    cursor,
    *,
    challenge_id,
    user_id,
):
    """
    Calculate one participant's progress using completed activities
    belonging to the challenge category.

    A completed activity contributes to the challenge only when:
    - Its activity type belongs to the challenge category.
    - Its event timestamp is within the challenge timeline.
    - It was recorded after the participant joined.
    """

    cursor.execute(
        """
        SELECT
            cp.status,
            cp.joined_at,

            c.start_at,
            c.end_at,
            c.status,

            GREATEST(
                CEIL(
                    EXTRACT(EPOCH FROM (c.end_at - c.start_at))
                    / 86400.0
                )::INTEGER,
                1
            ) AS duration_days,

            COALESCE(progress.completed_days, 0),
            COALESCE(progress.activity_count, 0),
            COALESCE(progress.current_day_activity_count, 0),
            COALESCE(
                progress.completed_day_numbers,
                ARRAY[]::INTEGER[]
            ),
            progress.last_activity_at

        FROM public.challenge_participants AS cp

        INNER JOIN public.challenges AS c
            ON c.id = cp.challenge_id

        LEFT JOIN LATERAL (
            SELECT
                COUNT(DISTINCT events.day_number)::INTEGER
                    AS completed_days,

                COUNT(*)::INTEGER
                    AS activity_count,

                COUNT(*) FILTER (
                    WHERE events.day_number = (
                        GREATEST(
                            FLOOR(
                                EXTRACT(
                                    EPOCH FROM (
                                        CURRENT_TIMESTAMP - c.start_at
                                    )
                                ) / 86400.0
                            )::INTEGER + 1,
                            1
                        )
                    )
                )::INTEGER AS current_day_activity_count,

                ARRAY_AGG(
                    DISTINCT events.day_number
                    ORDER BY events.day_number
                ) AS completed_day_numbers,

                MAX(events.event_at) AS last_activity_at

            FROM (
                SELECT
                    COALESCE(
                        ar.end_at,
                        ar.start_at,
                        ar.created_at
                    ) AS event_at,

                    FLOOR(
                        EXTRACT(
                            EPOCH FROM (
                                COALESCE(
                                    ar.end_at,
                                    ar.start_at,
                                    ar.created_at
                                ) - c.start_at
                            )
                        ) / 86400.0
                    )::INTEGER + 1 AS day_number

                FROM public.activity_records AS ar

                INNER JOIN public.activity_types AS at
                    ON at.id = ar.activity_type_id

                WHERE ar.user_id = cp.user_id
                  AND at.category_id = c.category_id
                  AND ar.status = 'completed'

                  AND COALESCE(
                    ar.end_at,
                    ar.start_at,
                    ar.created_at
                ) >= GREATEST(
                    COALESCE(cp.joined_at, c.start_at),
                    c.start_at
                )

                -- Challenge end boundary is exclusive.
                AND COALESCE(
                    ar.end_at,
                    ar.start_at,
                    ar.created_at
                ) < c.end_at

                -- Future activities must not count.
                AND COALESCE(
                    ar.end_at,
                    ar.start_at,
                    ar.created_at
                ) <= CURRENT_TIMESTAMP

                -- Only joined participants can earn progress.
                AND (
                    cp.status IN ('active', 'completed')

                    OR (
                        cp.status = 'left'
                        AND cp.left_at IS NOT NULL
                        AND COALESCE(
                            ar.end_at,
                            ar.start_at,
                            ar.created_at
                        ) <= cp.left_at
                    )
                )
            ) AS events

        ) AS progress ON TRUE

        WHERE cp.challenge_id = %s
          AND cp.user_id = %s
        """,
        [
            challenge_id,
            user_id,
        ],
    )

    row = cursor.fetchone()

    if row is None:
        return None

    (
        participant_status,
        joined_at,
        start_at,
        end_at,
        challenge_status,
        duration_days,
        completed_days,
        activity_count,
        current_day_activity_count,
        completed_day_numbers,
        last_activity_at,
    ) = row

    result = _calculate_challenge_progress_fields(
        start_at=start_at,
        end_at=end_at,
        challenge_status=challenge_status,
        duration_days=int(duration_days),
        completed_days=completed_days,
        activity_count=activity_count,
        current_day_activity_count=current_day_activity_count,
        completed_day_numbers=completed_day_numbers,
        last_activity_at=last_activity_at,
        participant_status=participant_status,
    )

    result["joined_at"] = (
        _serialize_datetime(joined_at)
        if joined_at
        else None
    )

    return result


def get_challenge_leaderboard(
    *,
    user_id,
    challenge_id,
    page=1,
    page_size=20,
):
    """
    Retrieve the challenge leaderboard.

    Users who disabled show_on_leaderboard are hidden from other users.
    The authenticated user can still see their own ranking.
    """

    user_id = _parse_uuid(user_id, "user_id")
    challenge_id = _parse_uuid(
        challenge_id,
        "challenge_id",
    )

    page = _parse_integer(
        page,
        "page",
        minimum=1,
    )

    page_size = _parse_integer(
        page_size,
        "page_size",
        minimum=1,
        maximum=50,
    )

    # Check that the challenge exists and is visible to this user.
    challenge = get_challenge_detail(
        user_id=user_id,
        challenge_id=challenge_id,
    )

    if challenge is None:
        return None

    participants = []

    with connection.cursor() as cursor:

        _sync_challenge_status(
            cursor,
            challenge_id=challenge_id,
        )

        cursor.execute(
            """
            SELECT
                cp.user_id,
                cp.status,
                cp.joined_at,

                COALESCE(
                    pref.show_on_leaderboard,
                    FALSE
                ) AS show_on_leaderboard,

                CASE
                    WHEN COALESCE(
                        pref.show_on_leaderboard,
                        FALSE
                    ) = TRUE
                    THEN COALESCE(
                        NULLIF(BTRIM(up.display_name), ''),
                        NULLIF(
                            BTRIM(
                                CONCAT_WS(
                                    ' ',
                                    u.first_name,
                                    u.last_name
                                )
                            ),
                            ''
                        ),
                        u.username
                    )

                    ELSE 'شما'
                END AS display_name,

                CASE
                    WHEN COALESCE(
                        pref.show_on_leaderboard,
                        FALSE
                    ) = TRUE
                    THEN up.avatar_url

                    ELSE NULL
                END AS avatar_url

            FROM public.challenge_participants AS cp

            INNER JOIN public.users AS u
                ON u.id = cp.user_id

            LEFT JOIN public.user_profiles AS up
                ON up.user_id = cp.user_id

            LEFT JOIN public.user_preferences AS pref
                ON pref.user_id = cp.user_id

            WHERE cp.challenge_id = %s
              AND cp.status IN ('active', 'completed')

            ORDER BY cp.joined_at ASC
            """,
            [challenge_id],
        )

        participant_rows = cursor.fetchall()

        for row in participant_rows:

            participant_user_id = str(row[0])
            participant_status = row[1]
            joined_at = row[2]
            show_on_leaderboard = row[3]
            display_name = row[4]
            avatar_url = row[5]

            is_me = participant_user_id == user_id

            if not show_on_leaderboard and not is_me:
                continue

            progress = _get_participant_progress(
                cursor,
                challenge_id=challenge_id,
                user_id=participant_user_id,
            )

            if progress is None:
                continue

            participants.append(
                {
                    "user": {
                        "id": participant_user_id,
                        "display_name": display_name,
                        "avatar_url": avatar_url,
                    },
                    "participant_status": participant_status,
                    "joined_at": _serialize_datetime(joined_at),
                    "is_me": is_me,
                    **progress,
                }
            )

    # Primary ranking criterion: number of completed challenge days.
    # Activity count and last activity are display-order tie breakers only.
    participants.sort(
        key=lambda item: (
            -item["score"],
            -item["activity_count"],
            item["last_activity_at"] or "",
            item["joined_at"] or "",
        )
    )

    # Dense ranking: equal scores share the same rank.
    current_rank = 0
    previous_score = None

    for participant in participants:

        score = participant["score"]

        if score != previous_score:
            current_rank += 1
            previous_score = score

        participant["rank"] = current_rank

    total_count = len(participants)

    total_pages = (
        ceil(total_count / page_size)
        if total_count
        else 0
    )

    offset = (page - 1) * page_size

    paginated_participants = participants[
        offset:offset + page_size
    ]

    my_result = next(
        (
            item
            for item in participants
            if item["is_me"]
        ),
        None,
    )

    return {
        "challenge_id": challenge_id,
        "count": total_count,
        "page": page,
        "page_size": page_size,
        "total_pages": total_pages,
        "next_page": (
            page + 1
            if page < total_pages
            else None
        ),
        "previous_page": (
            page - 1
            if page > 1
            else None
        ),
        "my_rank": (
            my_result["rank"]
            if my_result
            else None
        ),
        "my_score": (
            my_result["score"]
            if my_result
            else None
        ),
        "leaderboard": paginated_participants,
    }

# =========================================================
# Challenge discussion messages
# =========================================================


def _ensure_active_challenge_participant(cursor, user_id, challenge_id):
    """Require active membership before reading or writing challenge chat."""
    cursor.execute(
        """
        SELECT 1
        FROM public.challenge_participants AS cp
        INNER JOIN public.challenges AS c
            ON c.id = cp.challenge_id
        WHERE cp.challenge_id = %s
          AND cp.user_id = %s
          AND cp.status = 'active'
        LIMIT 1
        """,
        [challenge_id, user_id],
    )

    if cursor.fetchone() is None:
        raise PermissionError(
            "فقط اعضای فعال این چالش می‌توانند گفت‌وگو را مشاهده یا ارسال کنند."
        )


def assert_active_challenge_chat_participant(user_id, challenge_id):
    """Public access guard used by the authenticated WebSocket consumer."""
    user_id = _parse_uuid(user_id, "user_id")
    challenge_id = _parse_uuid(challenge_id, "challenge_id")

    with connection.cursor() as cursor:
        _ensure_active_challenge_participant(cursor, user_id, challenge_id)

    return True


def _schedule_challenge_chat_event(challenge_id, payload):
    """Publish chat events only after the PostgreSQL transaction commits."""
    from realtime.events import publish_challenge_chat_event

    transaction.on_commit(
        lambda saved_payload=payload: publish_challenge_chat_event(
            challenge_id,
            saved_payload,
        )
    )


def _parse_message_pagination(page=1, page_size=30):
    try:
        page = int(page)
        page_size = int(page_size)
    except (TypeError, ValueError, OverflowError):
        raise ValueError("شماره صفحه و اندازه صفحه باید عدد صحیح باشند.")

    if page < 1:
        raise ValueError("شماره صفحه باید حداقل ۱ باشد.")
    if page_size < 1 or page_size > 100:
        raise ValueError("اندازه صفحه باید بین ۱ تا ۱۰۰ باشد.")

    return page, page_size, (page - 1) * page_size


def _validate_challenge_message_body(body):
    if not isinstance(body, str):
        raise ValueError("متن پیام باید رشته باشد.")

    body = body.strip()

    if not body:
        raise ValueError("متن پیام نمی‌تواند خالی باشد.")

    if len(body) > 2000:
        raise ValueError("متن پیام حداکثر می‌تواند ۲۰۰۰ نویسه باشد.")

    return body


def _serialize_challenge_message(row, current_user_id):
    (
        message_id,
        challenge_id,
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
        "challenge_id": str(challenge_id),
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


CHALLENGE_MESSAGE_SELECT = """
    SELECT
        cm.id,
        cm.challenge_id,
        cm.sender_id,
        u.username,
        COALESCE(
            NULLIF(BTRIM(up.display_name), ''),
            NULLIF(BTRIM(CONCAT_WS(' ', u.first_name, u.last_name)), ''),
            u.username
        ) AS display_name,
        up.avatar_url,
        cm.body,
        cm.created_at,
        cm.updated_at,
        cm.deleted_at
    FROM public.challenge_messages AS cm
    INNER JOIN public.users AS u
        ON u.id = cm.sender_id
    LEFT JOIN public.user_profiles AS up
        ON up.user_id = u.id
"""


@transaction.atomic
def get_challenge_messages(
    user_id,
    challenge_id,
    page=1,
    page_size=30,
):
    user_id = _parse_uuid(user_id, "user_id")
    challenge_id = _parse_uuid(challenge_id, "challenge_id")
    page, page_size, offset = _parse_message_pagination(page, page_size)

    with connection.cursor() as cursor:
        _ensure_active_challenge_participant(
            cursor,
            user_id,
            challenge_id,
        )

        cursor.execute(
            """
            UPDATE public.challenge_participants
            SET last_read_at = CURRENT_TIMESTAMP
            WHERE challenge_id = %s
              AND user_id = %s
              AND status = 'active'
            """,
            [challenge_id, user_id],
        )

        cursor.execute(
            """
            SELECT COUNT(*)
            FROM public.challenge_messages
            WHERE challenge_id = %s
              AND deleted_at IS NULL
            """,
            [challenge_id],
        )
        total_count = int(cursor.fetchone()[0] or 0)

        cursor.execute(
            CHALLENGE_MESSAGE_SELECT
            + """
            WHERE cm.challenge_id = %s
              AND cm.deleted_at IS NULL
            ORDER BY cm.created_at DESC, cm.id DESC
            LIMIT %s OFFSET %s
            """,
            [challenge_id, page_size, offset],
        )
        rows = cursor.fetchall()

    total_pages = ceil(total_count / page_size) if total_count else 0

    return {
        "challenge_id": challenge_id,
        "count": total_count,
        "page": page,
        "page_size": page_size,
        "total_pages": total_pages,
        "next_page": page + 1 if page < total_pages else None,
        "previous_page": page - 1 if page > 1 and total_pages else None,
        "messages": [
            _serialize_challenge_message(row, user_id)
            for row in rows
        ],
    }


@transaction.atomic
def create_challenge_message(user_id, challenge_id, body):
    user_id = _parse_uuid(user_id, "user_id")
    challenge_id = _parse_uuid(challenge_id, "challenge_id")
    body = _validate_challenge_message_body(body)

    with connection.cursor() as cursor:
        _ensure_active_challenge_participant(
            cursor,
            user_id,
            challenge_id,
        )

        cursor.execute(
            """
            INSERT INTO public.challenge_messages (
                challenge_id,
                sender_id,
                body
            )
            VALUES (%s, %s, %s)
            RETURNING id
            """,
            [challenge_id, user_id, body],
        )
        message_id = cursor.fetchone()[0]

        cursor.execute(
            CHALLENGE_MESSAGE_SELECT
            + """
            WHERE cm.id = %s
              AND cm.challenge_id = %s
            """,
            [message_id, challenge_id],
        )
        row = cursor.fetchone()

    message = _serialize_challenge_message(row, user_id)
    _schedule_challenge_chat_event(
        challenge_id,
        {
            "type": "message.created",
            "challenge_id": challenge_id,
            "chat_message": message,
        },
    )
    return message


@transaction.atomic
def update_challenge_message(user_id, challenge_id, message_id, body):
    user_id = _parse_uuid(user_id, "user_id")
    challenge_id = _parse_uuid(challenge_id, "challenge_id")
    message_id = _parse_uuid(message_id, "message_id")
    body = _validate_challenge_message_body(body)

    with connection.cursor() as cursor:
        _ensure_active_challenge_participant(
            cursor,
            user_id,
            challenge_id,
        )

        cursor.execute(
            """
            UPDATE public.challenge_messages
            SET body = %s
            WHERE id = %s
              AND challenge_id = %s
              AND sender_id = %s
              AND deleted_at IS NULL
            RETURNING id
            """,
            [body, message_id, challenge_id, user_id],
        )
        updated = cursor.fetchone()

        if updated is None:
            raise LookupError(
                "پیام پیدا نشد یا اجازه ویرایش آن را ندارید."
            )

        cursor.execute(
            CHALLENGE_MESSAGE_SELECT
            + """
            WHERE cm.id = %s
              AND cm.challenge_id = %s
            """,
            [message_id, challenge_id],
        )
        row = cursor.fetchone()

    message = _serialize_challenge_message(row, user_id)
    _schedule_challenge_chat_event(
        challenge_id,
        {
            "type": "message.updated",
            "challenge_id": challenge_id,
            "chat_message": message,
        },
    )
    return message


@transaction.atomic
def delete_challenge_message(user_id, challenge_id, message_id):
    user_id = _parse_uuid(user_id, "user_id")
    challenge_id = _parse_uuid(challenge_id, "challenge_id")
    message_id = _parse_uuid(message_id, "message_id")

    with connection.cursor() as cursor:
        _ensure_active_challenge_participant(
            cursor,
            user_id,
            challenge_id,
        )

        cursor.execute(
            """
            UPDATE public.challenge_messages
            SET deleted_at = CURRENT_TIMESTAMP,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = %s
              AND challenge_id = %s
              AND sender_id = %s
              AND deleted_at IS NULL
            RETURNING id
            """,
            [message_id, challenge_id, user_id],
        )
        deleted = cursor.fetchone()
        if deleted is None:
            raise LookupError(
                "پیام پیدا نشد یا اجازه حذف آن را ندارید."
            )

        cursor.execute(
            CHALLENGE_MESSAGE_SELECT
            + """
            WHERE cm.id = %s
              AND cm.challenge_id = %s
            """,
            [message_id, challenge_id],
        )
        message_row = cursor.fetchone()

    message = _serialize_challenge_message(message_row, user_id)
    _schedule_challenge_chat_event(
        challenge_id,
        {
            "type": "message.deleted",
            "challenge_id": challenge_id,
            "message_id": str(message_id),
            "chat_message": message,
        },
    )

    # Preserve the existing REST response contract.
    return {
        "id": str(deleted[0]),
        "is_deleted": True,
    }
