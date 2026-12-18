import logging

from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework import status

from tracking.services import create_activity_record
from gamification.rewards import verify_activity_record


logger = logging.getLogger(__name__)


class ActivityRecordCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        try:
            activity = create_activity_record(
                user_id=request.user.pk,
                data=request.data,
            )

            return Response(
                {
                    "success": True,
                    "message": "فعالیت با موفقیت ثبت شد.",
                    "activity": activity,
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
                "Failed to create activity record."
            )

            return Response(
                {
                    "success": False,
                    "message": "خطایی هنگام ثبت فعالیت رخ داد.",
                },
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )


class ActivityRecordVerificationView(APIView):
    permission_classes = [IsAuthenticated]

    def patch(self, request, activity_id):
        # Only staff members and superusers can verify activities.
        if not (
            getattr(request.user, "is_staff", False)
            or getattr(request.user, "is_superuser", False)
        ):
            return Response(
                {
                    "success": False,
                    "message": "اجازه تأیید فعالیت‌ها را ندارید.",
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        try:
            result = verify_activity_record(
                activity_id=activity_id,
                actor_user_id=request.user.pk,
                decision=request.data.get("decision"),
            )

            return Response(
                {
                    "success": True,
                    "message": (
                        "فعالیت با موفقیت تأیید شد."
                        if result["verification_status"] == "approved"
                        else "فعالیت رد شد."
                    ),
                    "verification": result,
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
                "Failed to verify activity record."
            )

            return Response(
                {
                    "success": False,
                    "message": "خطایی هنگام بررسی فعالیت رخ داد.",
                },
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )