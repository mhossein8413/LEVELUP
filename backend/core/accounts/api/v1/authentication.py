from uuid import UUID

from django.db import connection

from rest_framework.exceptions import AuthenticationFailed

from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import InvalidToken
from rest_framework_simplejwt.settings import api_settings


class SQLUser:
    """
    Lightweight user object loaded from PostgreSQL using raw SQL.
    """

    def __init__(
        self,
        user_id,
        username,
        email,
        is_active,
        is_staff,
        is_superuser,
    ):
        self.id = user_id
        self.pk = user_id

        self.username = username
        self.email = email

        self.is_active = is_active
        self.is_staff = is_staff
        self.is_superuser = is_superuser

    @property
    def is_authenticated(self):
        return True

    @property
    def is_anonymous(self):
        return False

    def get_username(self):
        return self.username

    def __str__(self):
        return self.username


class RawSQLJWTAuthentication(JWTAuthentication):
    """
    JWT authentication using raw SQL instead of Django ORM.
    """

    def get_user(self, validated_token):

        try:
            user_id = UUID(
                str(validated_token[api_settings.USER_ID_CLAIM])
            )

        except (KeyError, TypeError, ValueError):
            raise InvalidToken(
                "توکن فاقد شناسه کاربری معتبر است."
            )

        with connection.cursor() as cursor:

            cursor.execute(
                """
                SELECT
                    id,
                    username,
                    email,
                    is_active,
                    is_staff,
                    is_superuser
                FROM public.users
                WHERE id = %s
                """,
                [user_id],
            )

            user_data = cursor.fetchone()

        if user_data is None:
            raise AuthenticationFailed(
                "کاربر موردنظر پیدا نشد.",
                code="user_not_found",
            )

        (
            user_id,
            username,
            email,
            is_active,
            is_staff,
            is_superuser,
        ) = user_data

        if not is_active:
            raise AuthenticationFailed(
                "حساب کاربری غیرفعال است.",
                code="user_inactive",
            )

        return SQLUser(
            user_id=user_id,
            username=username,
            email=email,
            is_active=is_active,
            is_staff=is_staff,
            is_superuser=is_superuser,
        )