import logging

from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework import status

from .serializers import ChallengeCreateSerializer

from challenges.services import (
    create_challenge,
    get_public_challenges,
    get_my_challenges,
    get_challenge_detail,
    join_challenge,
    leave_challenge,
    get_challenge_leaderboard,
    get_challenge_messages,
    create_challenge_message,
    update_challenge_message,
    delete_challenge_message,
)

logger = logging.getLogger(__name__)


class ChallengeListCreateAPIView(APIView):

    permission_classes = [IsAuthenticated]

    # =====================================
    # GET: Explore public challenges
    # =====================================

    def get(self, request):

        try:
            challenges = get_public_challenges(
                user_id=request.user.pk,

                search=request.query_params.get("search"),

                category_id=request.query_params.get(
                    "category_id"
                ),

                difficulty_level=request.query_params.get(
                    "difficulty_level"
                ),

                duration_days=request.query_params.get(
                    "duration_days"
                ),

                sort=request.query_params.get(
                    "sort",
                    "newest",
                ),

                page=request.query_params.get(
                    "page",
                    1,
                ),

                page_size=request.query_params.get(
                    "page_size",
                    12,
                ),
            )

            return Response(
                {
                    "success": True,
                    "message": "فهرست چالش‌های عمومی با موفقیت دریافت شد.",
                    **challenges,
                },
                status=status.HTTP_200_OK,
            )

        except ValueError as exc:

            return Response(
                {
                    "success": False,
                    "message": str(exc),
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        except Exception:

            logger.exception(
                "Failed to retrieve public challenges."
            )

            return Response(
                {
                    "success": False,
                    "message": "خطایی هنگام دریافت چالش‌ها رخ داد.",
                },
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

    # =====================================
    # POST: Create a challenge
    # =====================================

    def post(self, request):

        serializer = ChallengeCreateSerializer(
            data=request.data
        )

        if not serializer.is_valid():

            return Response(
                {
                    "success": False,
                    "message": "اطلاعات چالش معتبر نیست.",
                    "errors": serializer.errors,
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            challenge = create_challenge(
                creator_id=request.user.pk,
                data=serializer.validated_data,
            )

            return Response(
                {
                    "success": True,
                    "message": "چالش با موفقیت ایجاد شد.",
                    "challenge": challenge,
                },
                status=status.HTTP_201_CREATED,
            )

        except ValueError as exc:

            return Response(
                {
                    "success": False,
                    "message": str(exc),
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        except Exception:

            logger.exception(
                "Failed to create challenge."
            )

            return Response(
                {
                    "success": False,
                    "message": "خطایی هنگام ایجاد چالش رخ داد.",
                },
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

class MyChallengeListAPIView(APIView):

    permission_classes = [IsAuthenticated]

    def get(self, request):

        try:
            result = get_my_challenges(
                user_id=request.user.pk,

                challenge_status=request.query_params.get(
                    "status"
                ),

                page=request.query_params.get(
                    "page",
                    1,
                ),

                page_size=request.query_params.get(
                    "page_size",
                    12,
                ),
            )

            return Response(
                {
                    "success": True,
                    "message": "چالش‌های شما با موفقیت دریافت شدند.",
                    **result,
                },
                status=status.HTTP_200_OK,
            )

        except ValueError as exc:

            return Response(
                {
                    "success": False,
                    "message": str(exc),
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        except Exception:

            logger.exception(
                "Failed to retrieve user's challenges."
            )

            return Response(
                {
                    "success": False,
                    "message": "خطایی هنگام دریافت چالش‌های شما رخ داد.",
                },
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )


class ChallengeDetailAPIView(APIView):

    permission_classes = [IsAuthenticated]

    def get(self, request, challenge_id):

        try:
            challenge = get_challenge_detail(
                user_id=request.user.pk,
                challenge_id=challenge_id,
            )

            if challenge is None:
                return Response(
                    {
                        "success": False,
                        "message": "چالش موردنظر یافت نشد یا اجازه مشاهده آن را ندارید.",
                    },
                    status=status.HTTP_404_NOT_FOUND,
                )

            return Response(
                {
                    "success": True,
                    "message": "جزئیات چالش با موفقیت دریافت شد.",
                    "challenge": challenge,
                },
                status=status.HTTP_200_OK,
            )

        except ValueError as exc:

            return Response(
                {
                    "success": False,
                    "message": str(exc),
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        except Exception:

            logger.exception(
                "Failed to retrieve challenge detail."
            )

            return Response(
                {
                    "success": False,
                    "message": "خطایی هنگام دریافت جزئیات چالش رخ داد.",
                },
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )


class ChallengeJoinAPIView(APIView):

    permission_classes = [IsAuthenticated]

    def post(self, request, challenge_id):

        try:
            challenge = join_challenge(
                user_id=request.user.pk,
                challenge_id=challenge_id,
            )

            if challenge is None:
                return Response(
                    {
                        "success": False,
                        "message": "چالش موردنظر یافت نشد.",
                    },
                    status=status.HTTP_404_NOT_FOUND,
                )

            return Response(
                {
                    "success": True,
                    "message": "با موفقیت به چالش پیوستید.",
                    "challenge": challenge,
                },
                status=status.HTTP_200_OK,
            )

        except ValueError as exc:

            return Response(
                {
                    "success": False,
                    "message": str(exc),
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        except Exception:

            logger.exception(
                "Failed to join challenge."
            )

            return Response(
                {
                    "success": False,
                    "message": "خطایی هنگام پیوستن به چالش رخ داد.",
                },
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )


class ChallengeLeaveAPIView(APIView):

    permission_classes = [IsAuthenticated]

    def post(self, request, challenge_id):

        try:
            challenge = leave_challenge(
                user_id=request.user.pk,
                challenge_id=challenge_id,
            )

            if challenge is None:
                return Response(
                    {
                        "success": False,
                        "message": "چالش موردنظر یافت نشد.",
                    },
                    status=status.HTTP_404_NOT_FOUND,
                )

            return Response(
                {
                    "success": True,
                    "message": "با موفقیت از چالش خارج شدید.",
                    "challenge": challenge,
                },
                status=status.HTTP_200_OK,
            )

        except ValueError as exc:

            return Response(
                {
                    "success": False,
                    "message": str(exc),
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        except Exception:

            logger.exception(
                "Failed to leave challenge."
            )

            return Response(
                {
                    "success": False,
                    "message": "خطایی هنگام خروج از چالش رخ داد.",
                },
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

class ChallengeLeaderboardAPIView(APIView):

    permission_classes = [IsAuthenticated]

    def get(self, request, challenge_id):

        try:
            result = get_challenge_leaderboard(
                user_id=request.user.pk,
                challenge_id=challenge_id,
                page=request.query_params.get("page", 1),
                page_size=request.query_params.get("page_size", 20),
            )

            if result is None:
                return Response(
                    {
                        "success": False,
                        "message": "چالش موردنظر یافت نشد یا اجازه مشاهده آن را ندارید.",
                    },
                    status=status.HTTP_404_NOT_FOUND,
                )

            return Response(
                {
                    "success": True,
                    "message": "رتبه‌بندی چالش با موفقیت دریافت شد.",
                    **result,
                },
                status=status.HTTP_200_OK,
            )

        except ValueError as exc:

            return Response(
                {
                    "success": False,
                    "message": str(exc),
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        except Exception:

            logger.exception(
                "Failed to retrieve challenge leaderboard."
            )

            return Response(
                {
                    "success": False,
                    "message": "خطایی هنگام دریافت رتبه‌بندی چالش رخ داد.",
                },
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

class ChallengeMessageListCreateAPIView(APIView):
    """List recent challenge messages or send a new message."""

    permission_classes = [IsAuthenticated]

    def get(self, request, challenge_id):
        try:
            result = get_challenge_messages(
                user_id=request.user.pk,
                challenge_id=challenge_id,
                page=request.query_params.get("page", 1),
                page_size=request.query_params.get("page_size", 30),
            )
            return Response(
                {
                    "success": True,
                    "message": "پیام‌های چالش با موفقیت دریافت شدند.",
                    **result,
                },
                status=status.HTTP_200_OK,
            )
        except PermissionError as exc:
            return Response(
                {"success": False, "message": str(exc)},
                status=status.HTTP_403_FORBIDDEN,
            )
        except ValueError as exc:
            return Response(
                {"success": False, "message": str(exc)},
                status=status.HTTP_400_BAD_REQUEST,
            )
        except Exception:
            logger.exception("Failed to retrieve challenge messages.")
            return Response(
                {"success": False, "message": "خطا در دریافت پیام‌های چالش."},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

    def post(self, request, challenge_id):
        try:
            message = create_challenge_message(
                user_id=request.user.pk,
                challenge_id=challenge_id,
                body=request.data.get("body"),
            )
            return Response(
                {
                    "success": True,
                    "message": "پیام با موفقیت ارسال شد.",
                    "chat_message": message,
                },
                status=status.HTTP_201_CREATED,
            )
        except PermissionError as exc:
            return Response(
                {"success": False, "message": str(exc)},
                status=status.HTTP_403_FORBIDDEN,
            )
        except ValueError as exc:
            return Response(
                {"success": False, "message": str(exc)},
                status=status.HTTP_400_BAD_REQUEST,
            )
        except Exception:
            logger.exception("Failed to create challenge message.")
            return Response(
                {"success": False, "message": "خطا در ارسال پیام چالش."},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )


class ChallengeMessageDetailAPIView(APIView):
    """Edit or soft-delete a message owned by the authenticated sender."""

    permission_classes = [IsAuthenticated]

    def patch(self, request, challenge_id, message_id):
        try:
            message = update_challenge_message(
                user_id=request.user.pk,
                challenge_id=challenge_id,
                message_id=message_id,
                body=request.data.get("body"),
            )
            return Response(
                {
                    "success": True,
                    "message": "پیام با موفقیت ویرایش شد.",
                    "chat_message": message,
                },
                status=status.HTTP_200_OK,
            )
        except PermissionError as exc:
            return Response(
                {"success": False, "message": str(exc)},
                status=status.HTTP_403_FORBIDDEN,
            )
        except ValueError as exc:
            return Response(
                {"success": False, "message": str(exc)},
                status=status.HTTP_400_BAD_REQUEST,
            )
        except LookupError as exc:
            return Response(
                {"success": False, "message": str(exc)},
                status=status.HTTP_404_NOT_FOUND,
            )
        except Exception:
            logger.exception("Failed to update challenge message.")
            return Response(
                {"success": False, "message": "خطا در ویرایش پیام."},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

    def delete(self, request, challenge_id, message_id):
        try:
            result = delete_challenge_message(
                user_id=request.user.pk,
                challenge_id=challenge_id,
                message_id=message_id,
            )
            return Response(
                {
                    "success": True,
                    "message": "پیام با موفقیت حذف شد.",
                    "chat_message": result,
                },
                status=status.HTTP_200_OK,
            )
        except PermissionError as exc:
            return Response(
                {"success": False, "message": str(exc)},
                status=status.HTTP_403_FORBIDDEN,
            )
        except ValueError as exc:
            return Response(
                {"success": False, "message": str(exc)},
                status=status.HTTP_400_BAD_REQUEST,
            )
        except LookupError as exc:
            return Response(
                {"success": False, "message": str(exc)},
                status=status.HTTP_404_NOT_FOUND,
            )
        except Exception:
            logger.exception("Failed to delete challenge message.")
            return Response(
                {"success": False, "message": "خطا در حذف پیام."},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )
