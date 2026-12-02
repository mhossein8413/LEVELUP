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