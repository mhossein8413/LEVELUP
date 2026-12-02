from django.db import connection, transaction
from django.contrib.auth.hashers import check_password , make_password

from rest_framework.exceptions import AuthenticationFailed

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
    Register a new user using raw SQL.
    """

    # Normalize input data
    username = username.strip()
    email = email.strip().lower()
    phone_number = phone_number.strip()

    first_name = first_name.strip()
    last_name = last_name.strip()

    # Hash password
    password_hash = make_password(password)

    # Insert user into PostgreSQL
    with connection.cursor() as cursor:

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

    return SQLUser(
        user_id=user_id,
        username=username,
        email=email,
        is_active=is_active,
        is_staff=is_staff,
        is_superuser=is_superuser,
    )