import logging

from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from gamification.services import (
    get_gamification_summary,
    get_xp_transactions,
)
from gamification.leaderboard import get_global_leaderboard


logger = logging.getLogger(__name__)


class GamificationSummaryView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        try:
            summary = get_gamification_summary(user_id=request.user.pk)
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
                {"success": False, "message": str(exc)},
                status=status.HTTP_400_BAD_REQUEST,
            )
        except Exception:
            logger.exception("Failed to retrieve gamification summary.")
            return Response(
                {"success": False, "message": "خطا در دریافت اطلاعات گیمیفیکیشن."},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )


class XPTransactionHistoryView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        try:
            history = get_xp_transactions(
                user_id=request.user.pk,
                limit=request.query_params.get("limit", 20),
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
                {"success": False, "message": str(exc)},
                status=status.HTTP_400_BAD_REQUEST,
            )
        except Exception:
            logger.exception("Failed to retrieve XP transaction history.")
            return Response(
                {"success": False, "message": "خطا در دریافت تاریخچه XP."},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )


class GlobalLeaderboardView(APIView):
    """Public, opt-in global leaderboard for the selected time range."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        try:
            result = get_global_leaderboard(
                user_id=request.user.pk,
                period=request.query_params.get("period", "week"),
                page=request.query_params.get("page", 1),
                page_size=request.query_params.get("page_size", 20),
            )
            return Response(
                {
                    "success": True,
                    "message": "جدول رتبه‌بندی عمومی با موفقیت دریافت شد.",
                    **result,
                },
                status=status.HTTP_200_OK,
            )
        except ValueError as exc:
            return Response(
                {"success": False, "message": str(exc)},
                status=status.HTTP_400_BAD_REQUEST,
            )
        except Exception:
            logger.exception("Failed to retrieve global leaderboard.")
            return Response(
                {"success": False, "message": "خطا در دریافت جدول رتبه‌بندی."},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )
