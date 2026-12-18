import logging

from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework import status

from gamification.services import (
    get_gamification_summary,
    get_xp_transactions,
)


logger = logging.getLogger(__name__)


class GamificationSummaryView(APIView):

    permission_classes = [IsAuthenticated]

    def get(self, request):

        try:
            summary = get_gamification_summary(
                user_id=request.user.pk
            )

            return Response(
                {
                    "success": True,
                    "message": "اطلاعات گیمیفیکیشن با موفقیت دریافت شد.",
                    "gamification": summary,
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
                "Failed to retrieve gamification summary."
            )

            return Response(
                {
                    "success": False,
                    "message": "خطا در دریافت اطلاعات گیمیفیکیشن.",
                },
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )


class XPTransactionHistoryView(APIView):

    permission_classes = [IsAuthenticated]

    def get(self, request):

        try:
            limit = request.query_params.get("limit", 20)

            history = get_xp_transactions(
                user_id=request.user.pk,
                limit=limit,
            )

            return Response(
                {
                    "success": True,
                    "message": "تاریخچه XP با موفقیت دریافت شد.",
                    **history,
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
                "Failed to retrieve XP transaction history."
            )

            return Response(
                {
                    "success": False,
                    "message": "خطا در دریافت تاریخچه XP.",
                },
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )