from django.db import connection, transaction
from django.contrib.auth.hashers import check_password , make_password

from rest_framework.exceptions import AuthenticationFailed , ValidationError

from .authentication import SQLUser

def authenticate_user(identifier, password):
    """
    Authenticate a user using username or email and password.
    All database queries use raw SQL.
    """

    with connection.cursor() as cursor:

        # Find user by username or email
        cursor.execute(
            """
            SELECT
                id,
                username,
                email,
                password,
                is_active,
                is_staff,
                is_superuser
            FROM public.users
            WHERE
                LOWER(username) = LOWER(%s)
                OR (
                    email IS NOT NULL
                    AND LOWER(BTRIM(email)) = LOWER(%s)
                )
            LIMIT 2
            """,
            [identifier, identifier],
        )

        users = cursor.fetchall()

        # No matching user
        if not users:
            raise AuthenticationFailed(
                detail="نام کاربری یا ایمیل و رمز عبور اشتباه است."
            )

        # Identifier matches more than one account
        if len(users) > 1:
            raise AuthenticationFailed(
                detail=(
                    "شناسه ورود با بیش از یک حساب مطابقت دارد. "
                    "لطفاً از نام کاربری یا ایمیل دیگری استفاده کنید."
                )
            )

        (
            user_id,
            username,
            email,
            password_hash,
            is_active,
            is_staff,
            is_superuser,
        ) = users[0]

        # Verify password
        if not check_password(password, password_hash):
            raise AuthenticationFailed(
                detail="نام کاربری یا ایمیل و رمز عبور اشتباه است."
            )

        # Check account status
        if not is_active:
            raise AuthenticationFailed(
                detail=(
                    "حساب کاربری شما غیرفعال است. "
                    "برای دریافت راهنمایی با پشتیبانی تماس بگیرید."
                )
            )

        # Update last login timestamp
        cursor.execute(
            """
            UPDATE public.users
            SET last_login = CURRENT_TIMESTAMP
            WHERE id = %s
            """,
            [user_id],
        )

    return SQLUser(
        user_id=user_id,
        username=username,
        email=email,
        is_active=is_active,
        is_staff=is_staff,
        is_superuser=is_superuser,
    )

@transaction.atomic
def register_user(
    username,
    email,
    phone_number,
    password,
    first_name="",
    last_name="",
):
    """
    Register a new user and create their profile
    and preferences using raw SQL.
    """

    # 1. Normalize input data
    username = username.strip()
    email = email.strip().lower()
    phone_number = phone_number.strip()

    first_name = first_name.strip()
    last_name = last_name.strip()

    # 2. Generate password hash
    password_hash = make_password(password)

    # 3. Prepare initial profile data
    display_name = " ".join(
        part for part in (first_name, last_name) if part
    ) or None

    default_avatar = "avatars/default-avatar.png"

    # 4. Create all user-related records atomically
    with connection.cursor() as cursor:

        # Create user account
        cursor.execute(
            """
            INSERT INTO public.users (
                username,
                email,
                phone_number,
                password,
                first_name,
                last_name
            )
            VALUES (%s, %s, %s, %s, %s, %s)
            RETURNING
                id,
                username,
                email,
                is_active,
                is_staff,
                is_superuser
            """,
            [
                username,
                email,
                phone_number,
                password_hash,
                first_name,
                last_name,
            ],
        )

        user_data = cursor.fetchone()

        (
            user_id,
            username,
            email,
            is_active,
            is_staff,
            is_superuser,
        ) = user_data

        # Create user profile
        cursor.execute(
            """
            INSERT INTO public.user_profiles (
                user_id,
                display_name,
                avatar_url,
                timezone
            )
            VALUES (%s, %s, %s, %s)
            """,
            [
                user_id,
                display_name,
                default_avatar,
                "UTC",
            ],
        )

        # Create default user preferences
        cursor.execute(
            """
            INSERT INTO public.user_preferences (
                user_id
            )
            VALUES (%s)
            """,
            [user_id],
        )

    # 5. Return the created user
    return SQLUser(
        user_id=user_id,
        username=username,
        email=email,
        is_active=is_active,
        is_staff=is_staff,
        is_superuser=is_superuser,
    )

@transaction.atomic
def change_user_password(user_id, current_password, new_password):
    """
    Change a user's password using raw SQL.
    """

    with connection.cursor() as cursor:

        # 1. Get current password hash and account status
        cursor.execute(
            """
            SELECT
                password,
                is_active
            FROM public.users
            WHERE id = %s
            FOR UPDATE
            """,
            [user_id],
        )

        user_data = cursor.fetchone()

        # 2. Check whether user exists
        if user_data is None:
            raise AuthenticationFailed(
                "حساب کاربری موردنظر پیدا نشد."
            )

        password_hash, is_active = user_data

        # 3. Check account status
        if not is_active:
            raise AuthenticationFailed(
                "حساب کاربری شما غیرفعال است."
            )

        # 4. Verify current password
        if not check_password(current_password, password_hash):
            raise ValidationError({
                "current_password": [
                    "رمز عبور فعلی اشتباه است."
                ]
            })

        # 5. Hash new password
        new_password_hash = make_password(new_password)

        # 6. Update password in database
        cursor.execute(
            """
            UPDATE public.users
            SET password = %s
            WHERE id = %s
            """,
            [new_password_hash, user_id],
        )

    return True

def get_user_profile(user_id):
    """
    Retrieve user account and profile information
    using raw SQL.
    """

    with connection.cursor() as cursor:

        cursor.execute(
            """
            SELECT
                u.id,
                u.username,
                u.email,
                u.phone_number,
                u.first_name,
                u.last_name,
                u.date_joined,

                up.user_id,
                up.display_name,
                up.avatar_url,
                up.bio,
                up.timezone,
                up.created_at,
                up.updated_at

            FROM public.users AS u

            LEFT JOIN public.user_profiles AS up
                ON up.user_id = u.id

            WHERE u.id = %s
            """,
            [user_id],
        )

        user_data = cursor.fetchone()

    if user_data is None:
        return None

    (
        user_id,
        username,
        email,
        phone_number,
        first_name,
        last_name,
        date_joined,
        profile_user_id,
        display_name,
        avatar_url,
        bio,
        timezone,
        profile_created_at,
        profile_updated_at,
    ) = user_data

    return {
        "user": {
            "id": str(user_id),
            "username": username,
            "email": email,
            "phone_number": phone_number,
            "first_name": first_name,
            "last_name": last_name,
            "date_joined": date_joined,
        },

        "profile": (
            {
                "display_name": display_name,
                "avatar_url": avatar_url,
                "bio": bio,
                "timezone": timezone,
                "created_at": profile_created_at,
                "updated_at": profile_updated_at,
            }
            if profile_user_id is not None
            else None
        ),
    }

@transaction.atomic
def update_user_profile(user_id, **profile_data):
    allowed_fields = {
        "display_name": "display_name",
        "bio": "bio",
        "timezone": "timezone",
    }

    updates = []
    params = []

    for field, value in profile_data.items():
        column = allowed_fields.get(field)

        if column is None:
            raise ValueError(f"فیلد غیرمجاز: {field}")

        # مقادیر خالی این دو فیلد به NULL تبدیل می‌شوند.
        if field in ("display_name", "bio") and value == "":
            value = None

        updates.append(f"{column} = %s")
        params.append(value)

    if not updates:
        raise ValueError("هیچ فیلدی برای به‌روزرسانی ارسال نشده است.")

    params.append(user_id)

    with connection.cursor() as cursor:
        cursor.execute(
            f"""
            UPDATE public.user_profiles
            SET {", ".join(updates)}
            WHERE user_id = %s
            RETURNING
                display_name,
                avatar_url,
                bio,
                timezone,
                created_at,
                updated_at
            """,
            params
        )

        profile_data = cursor.fetchone()

    if profile_data is None:
        return None

    return {
        "display_name": profile_data[0],
        "avatar_url": profile_data[1],
        "bio": profile_data[2],
        "timezone": profile_data[3],
        "created_at": profile_data[4],
        "updated_at": profile_data[5],
    }

def get_user_preferences(user_id):
    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT
                profile_visibility,
                show_on_leaderboard,
                allow_friend_requests,
                show_activity,
                language,
                theme,
                notifications_push_enabled,
                notifications_sms_enabled,
                weekly_email_report_enabled,
                created_at,
                updated_at
            FROM public.user_preferences
            WHERE user_id = %s
            """,
            [user_id]
        )

        preferences = cursor.fetchone()

    if preferences is None:
        return None

    return {
        "profile_visibility": preferences[0],
        "show_on_leaderboard": preferences[1],
        "allow_friend_requests": preferences[2],
        "show_activity": preferences[3],
        "language": preferences[4],
        "theme": preferences[5],
        "notifications_push_enabled": preferences[6],
        "notifications_sms_enabled": preferences[7],
        "weekly_email_report_enabled": preferences[8],
        "created_at": preferences[9],
        "updated_at": preferences[10],
    }

def update_user_preferences(user_id, **preferences):
    allowed_fields = {
        "profile_visibility": "profile_visibility",
        "show_on_leaderboard": "show_on_leaderboard",
        "allow_friend_requests": "allow_friend_requests",
        "show_activity": "show_activity",
        "language": "language",
        "theme": "theme",
        "notifications_push_enabled": "notifications_push_enabled",
        "notifications_sms_enabled": "notifications_sms_enabled",
        "weekly_email_report_enabled": "weekly_email_report_enabled",
    }

    # فقط فیلدهای مجاز اجازه ورود به Query را دارند.
    update_fields = [
        (allowed_fields[field], value)
        for field, value in preferences.items()
        if field in allowed_fields
    ]

    if not update_fields:
        return None

    set_clause = ", ".join(
        f"{column} = %s"
        for column, _ in update_fields
    )

    sql = f"""
        UPDATE public.user_preferences
        SET {set_clause}
        WHERE user_id = %s
        RETURNING
            user_id,
            profile_visibility,
            show_on_leaderboard,
            allow_friend_requests,
            show_activity,
            language,
            theme,
            notifications_push_enabled,
            notifications_sms_enabled,
            weekly_email_report_enabled,
            created_at,
            updated_at;
    """

    params = [value for _, value in update_fields]
    params.append(user_id)

    with transaction.atomic():
        with connection.cursor() as cursor:
            cursor.execute(sql, params)
            row = cursor.fetchone()

    if row is None:
        return None

    columns = [
        "user_id",
        "profile_visibility",
        "show_on_leaderboard",
        "allow_friend_requests",
        "show_activity",
        "language",
        "theme",
        "notifications_push_enabled",
        "notifications_sms_enabled",
        "weekly_email_report_enabled",
        "created_at",
        "updated_at",
    ]

    return dict(zip(columns, row))

class InvalidInterestCategories(Exception):
    pass

def get_user_interests(user_id):
    """
    دریافت دسته‌بندی‌های انتخاب‌شده توسط کاربر.
    """

    with connection.cursor() as cursor:
        cursor.execute("""
            SELECT
                ac.id,
                ac.name,
                ac.description,
                ac.icon,
                ac.is_active,
                ui.created_at
            FROM public.user_interests AS ui
            JOIN public.activity_categories AS ac
                ON ac.id = ui.category_id
            WHERE ui.user_id = %s
            ORDER BY ac.name;
        """, [user_id])

        rows = cursor.fetchall()

    return [
        {
            "id": str(row[0]),
            "name": row[1],
            "description": row[2],
            "icon": row[3],
            "is_active": row[4],
            "selected_at": row[5],
        }
        for row in rows
    ]


def replace_user_interests(user_id, category_ids):
    """
    جایگزینی کامل علاقه‌مندی‌های قبلی کاربر با دسته‌بندی‌های جدید.
    فقط دسته‌بندی‌های فعال پذیرفته می‌شوند.
    """

    if not category_ids:
        raise InvalidInterestCategories(
            "حداقل یک دسته‌بندی باید انتخاب شود."
        )

    placeholders = ", ".join(["%s"] * len(category_ids))

    with transaction.atomic():
        with connection.cursor() as cursor:

            # بررسی وجود و فعال بودن تمام دسته‌بندی‌های ارسالی
            cursor.execute(
                f"""
                SELECT id
                FROM public.activity_categories
                WHERE is_active = TRUE
                  AND id IN ({placeholders})
                FOR SHARE;
                """,
                category_ids
            )

            valid_category_ids = {
                row[0] for row in cursor.fetchall()
            }

            requested_category_ids = set(category_ids)

            if valid_category_ids != requested_category_ids:
                raise InvalidInterestCategories(
                    "یک یا چند دسته‌بندی نامعتبر یا غیرفعال هستند."
                )

            # حذف علاقه‌مندی‌های قبلی
            cursor.execute("""
                DELETE FROM public.user_interests
                WHERE user_id = %s;
            """, [user_id])

            # ثبت علاقه‌مندی‌های جدید
            cursor.executemany(
                """
                INSERT INTO public.user_interests
                    (user_id, category_id)
                VALUES (%s, %s);
                """,
                [
                    (user_id, category_id)
                    for category_id in category_ids
                ]
            )

    return get_user_interests(user_id)

def get_active_activity_categories():
    """
    دریافت تمام دسته‌بندی‌های فعال از دیتابیس.
    """

    with connection.cursor() as cursor:
        cursor.execute("""
            SELECT
                id,
                name,
                description,
                icon
            FROM public.activity_categories
            WHERE is_active = TRUE
            ORDER BY name;
        """)

        rows = cursor.fetchall()

    return [
        {
            "id": str(row[0]),
            "name": row[1],
            "description": row[2],
            "icon": row[3],
        }
        for row in rows
    ]