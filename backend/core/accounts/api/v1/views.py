import logging

from uuid import UUID

from django.db import connection

from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.exceptions import TokenError

from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import AllowAny , IsAuthenticated
from rest_framework import status
from rest_framework.exceptions import AuthenticationFailed, ParseError , ValidationError as DRFValidationError

from .serializers import LoginSerializer , ChangePasswordSerializer , RegisterSerializer , RefreshTokenSerializer
from accounts.api.v1.services import authenticate_user , register_user , change_user_password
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