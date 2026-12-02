from rest_framework import serializers


class LoginSerializer(serializers.Serializer):

    identifier = serializers.CharField(
        required=True,
        trim_whitespace=True,
        error_messages={
            "required": "وارد کردن نام کاربری یا ایمیل الزامی است.",
            "blank": "نام کاربری یا ایمیل نمی‌تواند خالی باشد.",
            "invalid": "نام کاربری یا ایمیل واردشده معتبر نیست.",
        }
    )

    password = serializers.CharField(
        required=True,
        write_only=True,
        trim_whitespace=False,
        style={"input_type": "password"},
        error_messages={
            "required": "وارد کردن رمز عبور الزامی است.",
            "blank": "رمز عبور نمی‌تواند خالی باشد.",
        }
    )

class RefreshTokenSerializer(serializers.Serializer):

    refresh = serializers.CharField(
        required=True,
        write_only=True,
        trim_whitespace=True,
        error_messages={
            "required": "ارسال Refresh Token الزامی است.",
            "blank": "Refresh Token نمی‌تواند خالی باشد.",
        }
    )

from django.db import connection
from rest_framework import serializers


class RegisterSerializer(serializers.Serializer):

    username = serializers.RegexField(
        regex=r"^[A-Za-z0-9_.-]+$",
        min_length=3,
        max_length=50,
        error_messages={
            "required": "وارد کردن نام کاربری الزامی است.",
            "blank": "نام کاربری نمی‌تواند خالی باشد.",
            "invalid": "نام کاربری باید فقط شامل حروف لاتین، اعداد و _. - باشد.",
            "min_length": "نام کاربری باید حداقل ۳ کاراکتر باشد.",
            "max_length": "نام کاربری نمی‌تواند بیشتر از ۵۰ کاراکتر باشد.",
        }
    )

    email = serializers.EmailField(
        required=True,
        max_length=254,
        error_messages={
            "required": "وارد کردن ایمیل الزامی است.",
            "blank": "ایمیل نمی‌تواند خالی باشد.",
            "invalid": "فرمت ایمیل واردشده معتبر نیست.",
        }
    )

    phone_number = serializers.RegexField(
        regex=r"^09\d{9}$",
        min_length=11,
        max_length=11,
        error_messages={
            "required": "وارد کردن شماره موبایل الزامی است.",
            "blank": "شماره موبایل نمی‌تواند خالی باشد.",
            "invalid": "شماره موبایل باید ۱۱ رقم و با 09 شروع شود.",
        }
    )

    password = serializers.CharField(
        required=True,
        write_only=True,
        min_length=8,
        max_length=128,
        trim_whitespace=False,
        style={"input_type": "password"},
        error_messages={
            "required": "وارد کردن رمز عبور الزامی است.",
            "blank": "رمز عبور نمی‌تواند خالی باشد.",
            "min_length": "رمز عبور باید حداقل ۸ کاراکتر باشد.",
            "max_length": "رمز عبور بیش از حد طولانی است.",
        }
    )

    first_name = serializers.CharField(
        required=False,
        allow_blank=True,
        max_length=150
    )

    last_name = serializers.CharField(
        required=False,
        allow_blank=True,
        max_length=150
    )

    def validate(self, attrs):

        errors = {}

        with connection.cursor() as cursor:
            cursor.execute(
                """
                SELECT
                    EXISTS (
                        SELECT 1
                        FROM public.users
                        WHERE LOWER(BTRIM(username)) =
                              LOWER(BTRIM(%s))
                    ),
                    EXISTS (
                        SELECT 1
                        FROM public.users
                        WHERE LOWER(BTRIM(email)) =
                              LOWER(BTRIM(%s))
                    ),
                    EXISTS (
                        SELECT 1
                        FROM public.users
                        WHERE phone_number = %s
                    )
                """,
                [
                    attrs["username"],
                    attrs["email"],
                    attrs["phone_number"],
                ]
            )

            username_exists, email_exists, phone_exists = cursor.fetchone()

        if username_exists:
            errors["username"] = [
                "این نام کاربری قبلاً ثبت شده است."
            ]

        if email_exists:
            errors["email"] = [
                "این ایمیل قبلاً ثبت شده است."
            ]

        if phone_exists:
            errors["phone_number"] = [
                "این شماره موبایل قبلاً ثبت شده است."
            ]

        if errors:
            raise serializers.ValidationError(errors)

        return attrs