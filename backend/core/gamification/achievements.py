import json
from decimal import Decimal, InvalidOperation
from uuid import UUID
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from django.db import connection, transaction
from django.utils import timezone


CATEGORY_LABELS = {
    "streak": "استمرار و تعهد",
    "focus": "تمرکز و یادگیری",
    "social": "چالش‌های گروهی",
}

TIER_LABELS = {
    "bronze": "برنز",
    "silver": "نقره",
    "gold": "طلا",
    "legendary": "افسانه‌ای",
}

ALLOWED_CATEGORIES = {"all", *CATEGORY_LABELS.keys(), "legendary"}
ALLOWED_STATUSES = {"all", "unlocked", "locked"}
MAX_FEATURED_BADGES = 3


def _parse_uuid(value, field_name):
    try:
        return UUID(str(value))
    except (ValueError, TypeError, AttributeError):
        raise ValueError(f"{field_name} باید یک UUID معتبر باشد.")


def _parse_decimal(value):
    try:
        number = Decimal(str(value or 0))
    except (InvalidOperation, TypeError, ValueError):
        return Decimal("0")
    if not number.is_finite() or number < 0:
        return Decimal("0")
    return number


def _get_user_timezone_and_today(cursor, user_id):
    cursor.execute(
        """
        SELECT timezone
        FROM public.user_profiles
        WHERE user_id = %s
        """,
        [user_id],
    )
    row = cursor.fetchone()
    timezone_name = (row[0] if row and row[0] else "UTC")

    try:
        user_timezone = ZoneInfo(timezone_name)
    except (ZoneInfoNotFoundError, ValueError, TypeError):
        timezone_name = "UTC"
        user_timezone = ZoneInfo("UTC")

    return timezone_name, timezone.now().astimezone(user_timezone).date()


def _get_user_metrics(cursor, user_id, timezone_name):
    """Collect measurable progress only from validated, completed records."""
    cursor.execute(
        """
        SELECT
            COALESCE((
                SELECT us.longest_streak
                FROM public.user_streaks AS us
                WHERE us.user_id = %s
            ), 0) AS streak_days,

            COALESCE((
                SELECT SUM(ar.duration_seconds)
                FROM public.activity_records AS ar
                WHERE ar.user_id = %s
                  AND ar.source = 'timer'
                  AND ar.status = 'completed'
                  AND ar.verification_status = 'approved'
            ), 0) AS focus_seconds,

            COALESCE((
                SELECT COUNT(DISTINCT ar.local_date)
                FROM public.activity_records AS ar
                WHERE ar.user_id = %s
                  AND ar.status = 'completed'
                  AND ar.verification_status = 'approved'
                  AND ar.local_date >= (NOW() AT TIME ZONE %s)::date - 6
                  AND ar.local_date <= (NOW() AT TIME ZONE %s)::date
                  AND (
                      COALESCE(ar.start_at, ar.created_at)
                      AT TIME ZONE %s
                  )::time <= TIME '05:30'
            ), 0) AS early_bird_days,

            COALESCE((
                SELECT SUM(ar.quantity)
                FROM public.activity_records AS ar
                WHERE ar.user_id = %s
                  AND ar.status = 'completed'
                  AND ar.verification_status = 'approved'
                  AND LOWER(BTRIM(COALESCE(ar.unit, ''))) IN (
                      'page', 'pages', 'صفحه', 'ورق'
                  )
            ), 0) AS reading_pages,

            COALESCE((
                SELECT COUNT(*)
                FROM public.social_post_reactions AS spr
                INNER JOIN public.social_posts AS sp
                    ON sp.id = spr.post_id
                WHERE spr.user_id = %s
                  AND spr.reaction_type = 'cheer'
                  AND sp.author_id <> %s
                  AND sp.deleted_at IS NULL
                  AND EXISTS (
                      SELECT 1
                      FROM public.friendships AS f
                      WHERE f.status = 'accepted'
                        AND (
                            (f.user_low_id = spr.user_id
                             AND f.user_high_id = sp.author_id)
                            OR
                            (f.user_high_id = spr.user_id
                             AND f.user_low_id = sp.author_id)
                        )
                  )
            ), 0) AS cheer_reactions,

            COALESCE((
                SELECT COUNT(*)
                FROM public.activity_records AS ar
                INNER JOIN public.activity_types AS at
                    ON at.id = ar.activity_type_id
                WHERE ar.user_id = %s
                  AND ar.status = 'completed'
                  AND ar.verification_status = 'approved'
                  AND ar.duration_seconds >= 600
                  AND (
                      POSITION('meditat' IN LOWER(at.name)) > 0
                      OR POSITION('مدیتیشن' IN LOWER(at.name)) > 0
                      OR POSITION('مراقبه' IN LOWER(at.name)) > 0
                  )
            ), 0) AS meditation_sessions,

            COALESCE((
                SELECT COUNT(*)
                FROM public.challenge_participants AS cp
                WHERE cp.user_id = %s
                  AND cp.status = 'completed'
            ), 0) AS challenge_completions,

            COALESCE((
                SELECT MAX(challenge_members.member_count)
                FROM (
                    SELECT COUNT(*)::INTEGER AS member_count
                    FROM public.challenges AS c
                    INNER JOIN public.challenge_participants AS cp
                        ON cp.challenge_id = c.id
                    WHERE c.creator_id = %s
                      AND cp.status IN ('active', 'completed')
                    GROUP BY c.id
                ) AS challenge_members
            ), 0) AS challenge_leader_members,

            COALESCE((
                SELECT COUNT(*)
                FROM public.activity_records AS ar
                WHERE ar.user_id = %s
                  AND ar.status = 'completed'
                  AND ar.verification_status = 'approved'
            ), 0) AS activity_count
        """,
        [
            user_id,
            user_id,
            user_id,
            timezone_name,
            timezone_name,
            timezone_name,
            user_id,
            user_id,
            user_id,
            user_id,
            user_id,
            user_id,
            user_id,
        ],
    )
    row = cursor.fetchone()

    keys = (
        "streak_days",
        "focus_seconds",
        "early_bird_days",
        "reading_pages",
        "cheer_reactions",
        "meditation_sessions",
        "challenge_completions",
        "challenge_leader_members",
        "activity_count",
    )
    return {key: _parse_decimal(value) for key, value in zip(keys, row)}


def _serialize_badge(row):
    (
        user_badge_id,
        badge_id,
        code,
        title,
        description,
        category,
        tier,
        icon,
        xp_reward,
        criteria_type,
        criteria_target,
        progress_value,
        unlocked_at,
        is_featured,
    ) = row

    target = _parse_decimal(criteria_target)
    progress = _parse_decimal(progress_value)
    percent = (
        min(100.0, float((progress / target) * Decimal("100")))
        if target > 0
        else 0.0
    )
    remaining = max(target - progress, Decimal("0"))

    return {
        "id": str(user_badge_id),
        "badge_id": str(badge_id),
        "code": code,
        "title": title,
        "name": title,
        "description": description,
        "category": category,
        "category_label": CATEGORY_LABELS.get(category, category),
        "tier": tier,
        "tier_label": TIER_LABELS.get(tier, tier),
        "icon": icon,
        "xp_reward": int(xp_reward or 0),
        "criteria_type": criteria_type,
        "criteria_target": float(target),
        "progress_value": float(progress),
        "progress_percent": round(percent, 2),
        "remaining_value": float(remaining),
        "is_unlocked": unlocked_at is not None,
        "unlocked_at": unlocked_at.isoformat() if unlocked_at else None,
        "unlocked_at_label": unlocked_at.isoformat() if unlocked_at else None,
        "is_featured": bool(is_featured),
    }


def _fetch_user_badges(cursor, user_id):
    cursor.execute(
        """
        SELECT
            uab.id,
            ab.id,
            ab.code,
            ab.title,
            ab.description,
            ab.category,
            ab.tier,
            ab.icon,
            ab.xp_reward,
            ab.criteria_type,
            ab.criteria_target,
            uab.progress_value,
            uab.unlocked_at,
            uab.is_featured
        FROM public.achievement_badges AS ab
        INNER JOIN public.user_achievement_badges AS uab
            ON uab.badge_id = ab.id
        WHERE uab.user_id = %s
          AND ab.is_active = TRUE
        ORDER BY
            (uab.unlocked_at IS NULL) ASC,
            ab.sort_order ASC,
            ab.title ASC
        """,
        [user_id],
    )
    return [_serialize_badge(row) for row in cursor.fetchall()]


def _award_achievement_xp(
    cursor,
    *,
    user_id,
    user_badge_id,
    badge_code,
    badge_title,
    xp_reward,
    progress_value,
    criteria_target,
    local_date,
):
    if xp_reward <= 0:
        return 0

    metadata = json.dumps(
        {
            "badge_code": badge_code,
            "badge_title": badge_title,
            "progress_value": float(progress_value),
            "criteria_target": float(criteria_target),
        },
        ensure_ascii=False,
    )

    cursor.execute(
        """
        INSERT INTO public.xp_transactions (
            user_id,
            amount,
            transaction_type,
            source_id,
            source_date,
            description,
            metadata,
            created_by,
            rule_code,
            status
        )
        VALUES (
            %s,
            %s,
            'achievement_reward',
            %s,
            %s,
            %s,
            %s::JSONB,
            NULL,
            'achievement_unlocked',
            'awarded'
        )
        ON CONFLICT (user_id, source_id)
            WHERE transaction_type = 'achievement_reward'
        DO NOTHING
        RETURNING amount
        """,
        [
            user_id,
            xp_reward,
            user_badge_id,
            local_date,
            f"پاداش دریافت نشان: {badge_title}",
            metadata,
        ],
    )
    row = cursor.fetchone()
    return int(row[0]) if row else 0


@transaction.atomic
def sync_user_achievements(user_id):
    """Refresh badge progress and award each unlocked badge exactly once."""
    user_id = _parse_uuid(user_id, "user_id")
    newly_unlocked = []
    newly_awarded_xp = 0

    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT id FROM public.users WHERE id = %s FOR UPDATE",
            [user_id],
        )
        if cursor.fetchone() is None:
            raise ValueError("حساب کاربری پیدا نشد.")

        timezone_name, local_today = _get_user_timezone_and_today(
            cursor,
            user_id,
        )
        metrics = _get_user_metrics(
            cursor,
            user_id,
            timezone_name,
        )

        cursor.execute(
            """
            SELECT
                id,
                code,
                title,
                xp_reward,
                criteria_type,
                criteria_target
            FROM public.achievement_badges
            WHERE is_active = TRUE
            ORDER BY sort_order ASC, title ASC
            """
        )
        badge_rows = cursor.fetchall()

        for badge_row in badge_rows:
            (
                badge_id,
                badge_code,
                badge_title,
                xp_reward,
                criteria_type,
                criteria_target,
            ) = badge_row

            if criteria_type not in metrics:
                # Unknown criteria never unlock accidentally; progress remains zero.
                metric_value = Decimal("0")
            else:
                metric_value = metrics[criteria_type]

            target_value = _parse_decimal(criteria_target)
            is_now_eligible = target_value > 0 and metric_value >= target_value

            cursor.execute(
                """
                SELECT id, unlocked_at
                FROM public.user_achievement_badges
                WHERE user_id = %s AND badge_id = %s
                FOR UPDATE
                """,
                [user_id, badge_id],
            )
            existing = cursor.fetchone()

            if existing is None:
                cursor.execute(
                    """
                    INSERT INTO public.user_achievement_badges (
                        user_id,
                        badge_id,
                        progress_value,
                        unlocked_at,
                        is_featured
                    )
                    VALUES (
                        %s, %s, %s,
                        CASE WHEN %s THEN CURRENT_TIMESTAMP ELSE NULL END,
                        FALSE
                    )
                    RETURNING id, unlocked_at
                    """,
                    [
                        user_id,
                        badge_id,
                        metric_value,
                        is_now_eligible,
                    ],
                )
                user_badge_id, unlocked_at = cursor.fetchone()
                was_unlocked = False
            else:
                user_badge_id, previous_unlocked_at = existing
                was_unlocked = previous_unlocked_at is not None
                cursor.execute(
                    """
                    UPDATE public.user_achievement_badges
                    SET
                        progress_value = CASE
                            WHEN unlocked_at IS NOT NULL THEN GREATEST(
                                progress_value,
                                %s
                            )
                            ELSE %s
                        END,
                        unlocked_at = CASE
                            WHEN unlocked_at IS NOT NULL THEN unlocked_at
                            WHEN %s THEN CURRENT_TIMESTAMP
                            ELSE NULL
                        END,
                        updated_at = CURRENT_TIMESTAMP
                    WHERE id = %s
                    RETURNING unlocked_at
                    """,
                    [
                        metric_value,
                        metric_value,
                        is_now_eligible,
                        user_badge_id,
                    ],
                )
                unlocked_at = cursor.fetchone()[0]

            is_unlocked = unlocked_at is not None
            if is_unlocked and not was_unlocked:
                newly_unlocked.append(
                    {
                        "badge_id": str(badge_id),
                        "code": badge_code,
                        "title": badge_title,
                        "unlocked_at": unlocked_at.isoformat(),
                        "xp_reward": int(xp_reward or 0),
                    }
                )
                newly_awarded_xp += _award_achievement_xp(
                    cursor,
                    user_id=user_id,
                    user_badge_id=user_badge_id,
                    badge_code=badge_code,
                    badge_title=badge_title,
                    xp_reward=int(xp_reward or 0),
                    progress_value=metric_value,
                    criteria_target=target_value,
                    local_date=local_today,
                )

    return {
        "newly_unlocked": newly_unlocked,
        "newly_awarded_xp": newly_awarded_xp,
        "metrics": {key: float(value) for key, value in metrics.items()},
    }


def get_user_achievements(user_id, *, category="all", status_filter="all"):
    user_id = _parse_uuid(user_id, "user_id")
    category = str(category or "all").strip().lower()
    status_filter = str(status_filter or "all").strip().lower()

    if category not in ALLOWED_CATEGORIES:
        raise ValueError("فیلتر دسته‌بندی نشان معتبر نیست.")
    if status_filter not in ALLOWED_STATUSES:
        raise ValueError("فیلتر وضعیت نشان معتبر نیست.")

    sync_result = sync_user_achievements(user_id)

    with connection.cursor() as cursor:
        badges = _fetch_user_badges(cursor, user_id)

    total_count = len(badges)
    unlocked_badges = [badge for badge in badges if badge["is_unlocked"]]
    unlocked_count = len(unlocked_badges)

    category_counts = []
    for category_code, category_label in CATEGORY_LABELS.items():
        items = [badge for badge in badges if badge["category"] == category_code]
        category_counts.append(
            {
                "code": category_code,
                "label": category_label,
                "total": len(items),
                "unlocked": sum(1 for badge in items if badge["is_unlocked"]),
            }
        )

    visible_badges = badges
    if category == "legendary":
        visible_badges = [badge for badge in visible_badges if badge["tier"] == "legendary"]
    elif category != "all":
        visible_badges = [badge for badge in visible_badges if badge["category"] == category]

    if status_filter == "unlocked":
        visible_badges = [badge for badge in visible_badges if badge["is_unlocked"]]
    elif status_filter == "locked":
        visible_badges = [badge for badge in visible_badges if not badge["is_unlocked"]]

    recent_unlocked = sorted(
        unlocked_badges,
        key=lambda badge: badge["unlocked_at"] or "",
        reverse=True,
    )[:6]
    featured = [badge for badge in unlocked_badges if badge["is_featured"]]

    return {
        "summary": {
            "total_badges": total_count,
            "unlocked_badges": unlocked_count,
            "locked_badges": max(total_count - unlocked_count, 0),
            "completion_percent": round(
                (unlocked_count / total_count) * 100,
                2,
            ) if total_count else 0.0,
        },
        "categories": category_counts,
        "badges": visible_badges,
        "recent_unlocked": recent_unlocked,
        "featured": featured,
        "newly_unlocked": sync_result["newly_unlocked"],
        "newly_awarded_xp": sync_result["newly_awarded_xp"],
    }


def get_recent_user_achievements(user_id, limit=3):
    user_id = _parse_uuid(user_id, "user_id")
    try:
        limit = int(limit)
    except (TypeError, ValueError):
        raise ValueError("تعداد نشان‌های اخیر معتبر نیست.")
    if limit < 1 or limit > 10:
        raise ValueError("تعداد نشان‌های اخیر باید بین ۱ تا ۱۰ باشد.")

    sync_user_achievements(user_id)

    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT
                uab.id,
                ab.id,
                ab.code,
                ab.title,
                ab.description,
                ab.icon,
                uab.unlocked_at
            FROM public.user_achievement_badges AS uab
            INNER JOIN public.achievement_badges AS ab
                ON ab.id = uab.badge_id
            WHERE uab.user_id = %s
              AND uab.unlocked_at IS NOT NULL
              AND ab.is_active = TRUE
            ORDER BY uab.unlocked_at DESC, uab.id DESC
            LIMIT %s
            """,
            [user_id, limit],
        )
        rows = cursor.fetchall()

    return [
        {
            "id": str(row[0]),
            "badge_id": str(row[1]),
            "code": row[2],
            "title": row[3],
            "name": row[3],
            "description": row[4],
            "icon": row[5],
            "unlocked_at": row[6].isoformat() if row[6] else None,
            "unlocked_at_label": row[6].isoformat() if row[6] else None,
        }
        for row in rows
    ]


@transaction.atomic
def set_featured_achievements(user_id, badge_ids):
    user_id = _parse_uuid(user_id, "user_id")
    if not isinstance(badge_ids, list):
        raise ValueError("badge_ids باید یک آرایه باشد.")
    if len(badge_ids) > MAX_FEATURED_BADGES:
        raise ValueError("حداکثر ۳ نشان را می‌توان روی پروفایل انتخاب کرد.")

    parsed_ids = [_parse_uuid(item, "badge_id") for item in badge_ids]
    if len(set(parsed_ids)) != len(parsed_ids):
        raise ValueError("شناسه نشان تکراری است.")

    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT id FROM public.users WHERE id = %s FOR UPDATE",
            [user_id],
        )
        if cursor.fetchone() is None:
            raise ValueError("حساب کاربری پیدا نشد.")

        valid_ids = []
        for badge_id in parsed_ids:
            cursor.execute(
                """
                SELECT id
                FROM public.user_achievement_badges
                WHERE user_id = %s
                  AND badge_id = %s
                  AND unlocked_at IS NOT NULL
                FOR UPDATE
                """,
                [user_id, badge_id],
            )
            row = cursor.fetchone()
            if row is None:
                raise ValueError("فقط نشان‌های بازشده را می‌توان روی پروفایل انتخاب کرد.")
            valid_ids.append(badge_id)

        cursor.execute(
            """
            UPDATE public.user_achievement_badges
            SET is_featured = FALSE,
                updated_at = CURRENT_TIMESTAMP
            WHERE user_id = %s
            """,
            [user_id],
        )

        for badge_id in valid_ids:
            cursor.execute(
                """
                UPDATE public.user_achievement_badges
                SET is_featured = TRUE,
                    updated_at = CURRENT_TIMESTAMP
                WHERE user_id = %s AND badge_id = %s
                """,
                [user_id, badge_id],
            )

    result = get_user_achievements(user_id)
    return result["featured"]
