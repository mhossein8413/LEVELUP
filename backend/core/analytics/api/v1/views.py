import logging

from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework import status

from analytics.services import get_dashboard_data


logger = logging.getLogger(__name__)


class DashboardView(APIView):

    permission_classes = [IsAuthenticated]

    def get(self, request):

        try:
            dashboard_data = get_dashboard_data(
                user_id=request.user.id
            )

            return Response(
                {
                    "success": True,
                    "message": "اطلاعات داشبورد با موفقیت دریافت شد.",
                    "dashboard": dashboard_data,
                },
                status=status.HTTP_200_OK
            )

        except ValueError as exc:

            return Response(
                {
                    "success": False,
                    "message": str(exc),
                    "errors": None,
                },
                status=status.HTTP_404_NOT_FOUND
            )

        except Exception:

            logger.exception(
                "Failed to retrieve dashboard data."
            )

            return Response(
                {
                    "success": False,
                    "message": "خطایی هنگام دریافت اطلاعات داشبورد رخ داد.",
                    "errors": None,
                },
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )
        