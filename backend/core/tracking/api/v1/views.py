
import logging

from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework import status

from tracking.services import create_activity_record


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
