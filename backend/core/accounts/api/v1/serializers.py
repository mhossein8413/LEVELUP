from rest_framework import serializers
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError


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

class ChangePasswordSerializer(serializers.Serializer):

    current_password = serializers.CharField(
        required=True,
        write_only=True,
        trim_whitespace=False,
        error_messages={
            "required": "وارد کردن رمز عبور فعلی الزامی است.",
            "blank": "رمز عبور فعلی نمی‌تواند خالی باشد.",
        }
    )

    new_password = serializers.CharField(
        required=True,
        write_only=True,
        trim_whitespace=False,
        error_messages={
            "required": "وارد کردن رمز عبور جدید الزامی است.",
            "blank": "رمز عبور جدید نمی‌تواند خالی باشد.",
        }
    )

    confirm_password = serializers.CharField(
        required=True,
        write_only=True,
        trim_whitespace=False,
        error_messages={
            "required": "تکرار رمز عبور جدید الزامی است.",
            "blank": "تکرار رمز عبور نمی‌تواند خالی باشد.",
        }
    )

    def validate_new_password(self, value):

        try:
            validate_password(
                value,
                user=self.context["request"].user
            )

        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.messages)

        return value

    def validate(self, attrs):

        if attrs["new_password"] != attrs["confirm_password"]:
            raise serializers.ValidationError({
                "confirm_password": [
                    "رمز عبور جدید و تکرار آن یکسان نیستند."
                ]
            })

        if attrs["current_password"] == attrs["new_password"]:
            raise serializers.ValidationError({
                "new_password": [
                    "رمز عبور جدید باید با رمز عبور فعلی متفاوت باشد."
                ]
            })

        return attrs

class ProfileUpdateSerializer(serializers.Serializer):
    display_name = serializers.CharField(
        max_length=100,
        required=False,
        allow_null=True,
        allow_blank=True
    )

    bio = serializers.CharField(
        required=False,
        allow_null=True,
        allow_blank=True
    )

    timezone = serializers.CharField(
        max_length=100,
        required=False,
        allow_blank=False
    )

    def validate(self, attrs):
        if not attrs:
            raise serializers.ValidationError(
                "حداقل یکی از فیلدهای پروفایل باید ارسال شود."
            )

        return attrs

class PreferencesUpdateSerializer(serializers.Serializer):

    # Privacy Settings
    profile_visibility = serializers.ChoiceField(
        choices=["public", "friends", "private"],
        required=False
    )

    show_on_leaderboard = serializers.BooleanField(
        required=False
    )

    allow_friend_requests = serializers.BooleanField(
        required=False
    )

    show_activity = serializers.BooleanField(
        required=False
    )

    # Personalization
    language = serializers.CharField(
        max_length=10,
        required=False,
        allow_blank=False
    )

    theme = serializers.ChoiceField(
        choices=["light", "dark", "system"],
        required=False
    )

    # Notification Settings
    notifications_push_enabled = serializers.BooleanField(
        required=False
    )

    notifications_sms_enabled = serializers.BooleanField(
        required=False
    )

    weekly_email_report_enabled = serializers.BooleanField(
        required=False
    )

    def validate(self, attrs):

        if not attrs:
            raise serializers.ValidationError(
                "حداقل یک تنظیم باید برای به‌روزرسانی ارسال شود."
            )

        return attrs

class UserInterestsSerializer(serializers.Serializer):

    category_ids = serializers.ListField(
        child=serializers.UUIDField(),
        required=True,
        allow_empty=False,
        error_messages={
            "required": "انتخاب دسته‌بندی‌ها الزامی است.",
            "empty": "حداقل یک دسته‌بندی باید انتخاب شود.",
            "not_a_list": "دسته‌بندی‌ها باید به‌صورت یک لیست ارسال شوند.",
        }
    )

    def validate_category_ids(self, value):

        # Prevent duplicate category IDs
        if len(value) != len(set(value)):
            raise serializers.ValidationError(
                "یک دسته‌بندی را نمی‌توانید چند بار انتخاب کنید."
            )

        return value