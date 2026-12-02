import logging

from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import AllowAny
from rest_framework import status
from rest_framework.exceptions import AuthenticationFailed, ParseError

from .serializers import LoginSerializer
from accounts.api.v1.services import authenticate_user
from accounts.api.v1.tokens import create_jwt_tokens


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