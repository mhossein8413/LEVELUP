import logging

from uuid import UUID
import re

from django.db import connection

from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.exceptions import TokenError

from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import AllowAny , IsAuthenticated
from rest_framework import status
from rest_framework.exceptions import AuthenticationFailed, ParseError , ValidationError as DRFValidationError

from .serializers import (LoginSerializer , ChangePasswordSerializer , RegisterSerializer , RefreshTokenSerializer ,
    ProfileUpdateSerializer,
    PreferencesUpdateSerializer,
    UserInterestsSerializer)
from accounts.api.v1.services import (authenticate_user , register_user , change_user_password , get_user_profile ,
    update_user_profile,
    get_user_preferences,
    update_user_preferences,
    get_user_interests,
    replace_user_interests,
    InvalidInterestCategories,
    get_active_activity_categories
    )
from accounts.api.v1.tokens import create_jwt_tokens

from django.db import transaction, IntegrityError

logger = logging.getLogger(__name__)

class LoginView(APIView):

    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):

        try:
            # 1. Validate input data
            serializer = LoginSerializer(data=request.data)

            if not serializer.is_valid():
                return Response(
                    {
                        "success": False,
                        "message": "اطلاعات واردشده معتبر نیست.",
                        "errors": serializer.errors,
                    },
                    status=status.HTTP_400_BAD_REQUEST
                )

            identifier = serializer.validated_data["identifier"]
            password = serializer.validated_data["password"]

            # 2. Authenticate user
            user = authenticate_user(
                identifier=identifier,
                password=password
            )

            # 3. Generate JWT tokens
            tokens = create_jwt_tokens(user)

            # 4. Successful response
            return Response(
                {
                    "success": True,
                    "message": "خوش آمدید! ورود شما با موفقیت انجام شد.",
                    "user": {
                        "id": str(user.id),
                        "username": user.username,
                        "email": user.email,
                    },
                    "tokens": tokens,
                },
                status=status.HTTP_200_OK
            )

        except AuthenticationFailed as exc:

            return Response(
                {
                    "success": False,
                    "message": str(exc.detail),
                    "errors": None,
                },
                status=status.HTTP_401_UNAUTHORIZED
            )

        except ParseError:

            return Response(
                {
                    "success": False,
                    "message": "ساختار اطلاعات ارسالی نامعتبر است.",
                    "errors": None,
                },
                status=status.HTTP_400_BAD_REQUEST
            )

        except Exception:
            logger.exception("Unexpected error during login")

            return Response(
                {
                    "success": False,
                    "message": (
                        "خطایی در سرور رخ داده است. "
                        "لطفاً بعداً دوباره تلاش کنید."
                    ),
                    "errors": None,
                },
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )

class RefreshView(APIView):

    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):

        serializer = RefreshTokenSerializer(data=request.data)

        if not serializer.is_valid():
            return Response(
                {
                    "success": False,
                    "message": "اطلاعات ارسالی معتبر نیست.",
                    "errors": serializer.errors,
                },
                status=status.HTTP_400_BAD_REQUEST
            )

        refresh_value = serializer.validated_data["refresh"]

        try:
            # Validate refresh token signature and expiration
            refresh = RefreshToken(refresh_value)

            # Extract user UUID
            user_id = UUID(str(refresh["user_id"]))

        except (TokenError, KeyError, TypeError, ValueError):
            return Response(
                {
                    "success": False,
                    "message": "Refresh Token نامعتبر یا منقضی شده است. لطفاً دوباره وارد شوید.",
                    "errors": None,
                },
                status=status.HTTP_401_UNAUTHORIZED
            )

        # Check user existence and account status using raw SQL
        with connection.cursor() as cursor:
            cursor.execute(
                """
                SELECT
                    id,
                    username,
                    email,
                    is_active
                FROM public.users
                WHERE id = %s
                """,
                [user_id],
            )

            user_data = cursor.fetchone()   

        if user_data is None:
            return Response(
                {
                    "success": False,
                    "message": "حساب کاربری موردنظر پیدا نشد.",
                    "errors": None,
                },
                status=status.HTTP_401_UNAUTHORIZED
            )

        user_id, username, email, is_active = user_data

        if not is_active:
            return Response(
                {
                    "success": False,
                    "message": "حساب کاربری شما غیرفعال است.",
                    "errors": None,
                },
                status=status.HTTP_401_UNAUTHORIZED
            )

        # Generate a new access token
        access_token = refresh.access_token

        return Response(
            {
                "success": True,
                "message": "توکن دسترسی با موفقیت تمدید شد.",

                "user": {
                    "id": str(user_id),
                    "username": username,
                    "email": email,
                },

                "tokens": {
                    "access": str(access_token),
                    "refresh": str(refresh),
                },
            },
            status=status.HTTP_200_OK
        )


class UsernameAvailabilityView(APIView):

    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request):

        username = request.query_params.get(
            "username", ""
        ).strip()

        # Validate username format
        if not re.fullmatch(
            r"[A-Za-z0-9_.-]{3,50}",
            username
        ):
            return Response(
                {
                    "success": False,
                    "available": False,
                    "message": (
                        "نام کاربری باید ۳ تا ۵۰ کاراکتر "
                        "و شامل حروف لاتین، اعداد و _. - باشد."
                    ),
                    "errors": {
                        "username": [
                            "فرمت نام کاربری معتبر نیست."
                        ]
                    }
                },
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            with connection.cursor() as cursor:

                cursor.execute(
                    """
                    SELECT EXISTS (
                        SELECT 1
                        FROM public.users
                        WHERE LOWER(BTRIM(username)) =
                              LOWER(BTRIM(%s))
                    )
                    """,
                    [username]
                )

                username_exists = cursor.fetchone()[0]

            if username_exists:
                return Response(
                    {
                        "success": True,
                        "available": False,
                        "message": "این نام کاربری قبلاً ثبت شده است."
                    },
                    status=status.HTTP_200_OK
                )

            return Response(
                {
                    "success": True,
                    "available": True,
                    "message": "این نام کاربری در دسترس است."
                },
                status=status.HTTP_200_OK
            )

        except Exception:
            logger.exception(
                "Username availability check failed."
            )

            return Response(
                {
                    "success": False,
                    "available": False,
                    "message": "خطا در بررسی نام کاربری.",
                    "errors": None
                },
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )


class RegisterView(APIView):

    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):

        try:
            # 1. Validate registration data
            serializer = RegisterSerializer(data=request.data)

            if not serializer.is_valid():
                return Response(
                    {
                        "success": False,
                        "message": "اطلاعات ثبت‌نام معتبر نیست.",
                        "errors": serializer.errors,
                    },
                    status=status.HTTP_400_BAD_REQUEST
                )

            # 2. Create user and generate tokens atomically
            with transaction.atomic():

                user = register_user(
                    **serializer.validated_data
                )

                tokens = create_jwt_tokens(user)

            # 3. Successful response
            return Response(
                {
                    "success": True,
                    "message": "حساب کاربری شما با موفقیت ایجاد شد.",

                    "user": {
                        "id": str(user.id),
                        "username": user.username,
                        "email": user.email,
                    },

                    "tokens": tokens,
                },
                status=status.HTTP_201_CREATED
            )

        except IntegrityError:

            return Response(
                {
                    "success": False,
                    "message": (
                        "اطلاعات واردشده با حساب دیگری تداخل دارد. "
                        "لطفاً اطلاعات خود را بررسی کنید."
                    ),
                    "errors": None,
                },
                status=status.HTTP_409_CONFLICT
            )

        except ParseError:

            return Response(
                {
                    "success": False,
                    "message": "ساختار اطلاعات ارسالی نامعتبر است.",
                    "errors": None,
                },
                status=status.HTTP_400_BAD_REQUEST
            )

        except Exception:
            logger.exception("Unexpected error during registration")

            return Response(
                {
                    "success": False,
                    "message": (
                        "خطایی در سرور رخ داده است. "
                        "لطفاً بعداً دوباره تلاش کنید."
                    ),
                    "errors": None,
                },
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )

class ChangePasswordView(APIView):

    permission_classes = [IsAuthenticated]

    def post(self, request):

        # 1. Validate input data
        serializer = ChangePasswordSerializer(
            data=request.data,
            context={"request": request}
        )

        if not serializer.is_valid():
            return Response(
                {
                    "success": False,
                    "message": "اطلاعات واردشده معتبر نیست.",
                    "errors": serializer.errors,
                },
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            # 2. Change password using raw SQL
            change_user_password(
                user_id=request.user.id,
                current_password=serializer.validated_data[
                    "current_password"
                ],
                new_password=serializer.validated_data[
                    "new_password"
                ],
            )

            # 3. Successful response
            return Response(
                {
                    "success": True,
                    "message": "رمز عبور شما با موفقیت تغییر کرد.",
                    "user": {
                        "id": str(request.user.id),
                        "username": request.user.username,
                        "email": request.user.email,
                    },
                },
                status=status.HTTP_200_OK
            )

        except DRFValidationError as exc:

            return Response(
                {
                    "success": False,
                    "message": "رمز عبور فعلی اشتباه است.",
                    "errors": exc.detail,
                },
                status=status.HTTP_400_BAD_REQUEST
            )

        except AuthenticationFailed as exc:

            return Response(
                {
                    "success": False,
                    "message": str(exc.detail),
                    "errors": None,
                },
                status=status.HTTP_401_UNAUTHORIZED
            )

        except Exception:
            logger.exception(
                "Unexpected error while changing user password"
            )

            return Response(
                {
                    "success": False,
                    "message": (
                        "خطایی در سرور رخ داده است. "
                        "لطفاً بعداً دوباره تلاش کنید."
                    ),
                    "errors": None,
                },
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )

class ProfileView(APIView):

    permission_classes = [IsAuthenticated]

    def get(self, request):

        try:
            # Retrieve the authenticated user's profile
            profile_data = get_user_profile(request.user.id)

            if profile_data is None:
                return Response(
                    {
                        "success": False,
                        "message": "حساب کاربری موردنظر پیدا نشد.",
                        "errors": None,
                    },
                    status=status.HTTP_404_NOT_FOUND
                )

            return Response(
                {
                    "success": True,
                    "message": "اطلاعات پروفایل با موفقیت دریافت شد.",
                    "user": profile_data["user"],
                    "profile": profile_data["profile"],
                },
                status=status.HTTP_200_OK
            )

        except Exception:
            logger.exception(
                "Unexpected error while retrieving user profile"
            )

            return Response(
                {
                    "success": False,
                    "message": (
                        "خطایی هنگام دریافت اطلاعات پروفایل رخ داد."
                    ),
                    "errors": None,
                },
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )

    def patch(self, request):
        serializer = ProfileUpdateSerializer(data=request.data)

        if not serializer.is_valid():
            return Response(
                {
                    "success": False,
                    "message": "اطلاعات ارسالی معتبر نیست.",
                    "errors": serializer.errors,
                },
                status=400
            )

        try:
            profile = update_user_profile(
                request.user.id,
                **serializer.validated_data
            )

            if profile is None:
                return Response(
                    {
                        "success": False,
                        "message": "پروفایل کاربر پیدا نشد.",
                        "errors": None,
                    },
                    status=404
                )

            return Response(
                {
                    "success": True,
                    "message": "پروفایل با موفقیت به‌روزرسانی شد.",
                    "profile": profile,
                },
                status=200
            )

        except Exception:
            logger.exception("Profile update failed.")

            return Response(
                {
                    "success": False,
                    "message": "خطایی هنگام به‌روزرسانی پروفایل رخ داد.",
                    "errors": None,
                },
                status=500
            )

class PreferencesView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        try:
            preferences = get_user_preferences(request.user.id)

            if preferences is None:
                return Response(
                    {
                        "success": False,
                        "message": "تنظیمات کاربر پیدا نشد.",
                        "errors": None,
                    },
                    status=404
                )

            return Response(
                {
                    "success": True,
                    "message": "تنظیمات کاربر با موفقیت دریافت شد.",
                    "preferences": preferences,
                },
                status=200
            )

        except Exception:
            logger.exception("Get user preferences failed.")

            return Response(
                {
                    "success": False,
                    "message": "خطایی هنگام دریافت تنظیمات کاربر رخ داد.",
                    "errors": None,
                },
                status=500
            )
    def patch(self, request):

        # 1. Validate input data
        serializer = PreferencesUpdateSerializer(
            data=request.data
        )

        if not serializer.is_valid():
            return Response(
                {
                    "success": False,
                    "message": "اطلاعات تنظیمات معتبر نیست.",
                    "errors": serializer.errors,
                },
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            # 2. Update preferences using raw SQL
            preferences = update_user_preferences(
                request.user.id,
                **serializer.validated_data
            )

            # 3. Check whether preferences exist
            if preferences is None:
                return Response(
                    {
                        "success": False,
                        "message": "تنظیمات کاربر پیدا نشد.",
                        "errors": None,
                    },
                    status=status.HTTP_404_NOT_FOUND
                )

            # Remove internal user_id from API response
            preferences.pop("user_id", None)

            # 4. Successful response
            return Response(
                {
                    "success": True,
                    "message": "تنظیمات کاربر با موفقیت به‌روزرسانی شد.",
                    "preferences": preferences,
                },
                status=status.HTTP_200_OK
            )

        except Exception:
            logger.exception("Update user preferences failed.")

            return Response(
                {
                    "success": False,
                    "message": "خطایی هنگام به‌روزرسانی تنظیمات رخ داد.",
                    "errors": None,
                },
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )

class MeView(APIView):
    """
    Return information about the authenticated user.
    """

    permission_classes = [IsAuthenticated]

    def get(self, request):

        user = request.user

        return Response(
            {
                "success": True,
                "message": "اطلاعات کاربر با موفقیت دریافت شد.",
                "code": "user_retrieved",

                "user": {
                    "id": user.id,
                },
            },
            status=status.HTTP_200_OK,
        )

class UserInterestsView(APIView):

    permission_classes = [IsAuthenticated]

    # =====================================
    # GET: Retrieve user's interests
    # =====================================

    def get(self, request):

        try:
            interests = get_user_interests(request.user.id)

            return Response(
                {
                    "success": True,
                    "message": "علاقه‌مندی‌های کاربر با موفقیت دریافت شدند.",
                    "interests": interests,
                    "count": len(interests),
                },
                status=status.HTTP_200_OK
            )

        except Exception:
            logger.exception(
                "Failed to retrieve user interests."
            )

            return Response(
                {
                    "success": False,
                    "message": "خطایی هنگام دریافت علاقه‌مندی‌ها رخ داد.",
                    "errors": None,
                },
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )

    # =====================================
    # PUT: Replace user's interests
    # =====================================

    def put(self, request):

        serializer = UserInterestsSerializer(
            data=request.data
        )

        if not serializer.is_valid():

            return Response(
                {
                    "success": False,
                    "message": "اطلاعات علاقه‌مندی‌ها معتبر نیست.",
                    "errors": serializer.errors,
                },
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            interests = replace_user_interests(
                user_id=request.user.id,
                category_ids=serializer.validated_data["category_ids"],
            )

            return Response(
                {
                    "success": True,
                    "message": "علاقه‌مندی‌های شما با موفقیت به‌روزرسانی شدند.",
                    "interests": interests,
                    "count": len(interests),
                },
                status=status.HTTP_200_OK
            )

        except InvalidInterestCategories as exc:

            return Response(
                {
                    "success": False,
                    "message": str(exc),
                    "errors": None,
                },
                status=status.HTTP_400_BAD_REQUEST
            )

        except Exception:
            logger.exception(
                "Failed to update user interests."
            )

            return Response(
                {
                    "success": False,
                    "message": "خطایی هنگام ذخیره علاقه‌مندی‌ها رخ داد.",
                    "errors": None,
                },
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )


class ActivityCategoriesView(APIView):

    permission_classes = [IsAuthenticated]

    def get(self, request):

        try:
            categories = get_active_activity_categories()

            return Response(
                {
                    "success": True,
                    "message": "دسته‌بندی‌های فعالیت با موفقیت دریافت شدند.",
                    "categories": categories,
                    "count": len(categories),
                },
                status=status.HTTP_200_OK
            )

        except Exception:
            logger.exception(
                "Failed to retrieve activity categories."
            )

            return Response(
                {
                    "success": False,
                    "message": "خطایی هنگام دریافت دسته‌بندی‌ها رخ داد.",
                    "errors": None,
                },
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )
