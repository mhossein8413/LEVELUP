import logging

from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from gamification.achievements import (
    get_recent_user_achievements,
    get_user_achievements,
    set_featured_achievements,
)

logger = logging.getLogger(__name__)


class AchievementListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        try:
            result = get_user_achievements(
                user_id=request.user.pk,
                category=request.query_params.get("category", "all"),
                status_filter=request.query_params.get("status", "all"),
            )
            return Response(
                {
                    "success": True,
                    "message": "فهرست دستاوردها و نشان‌ها دریافت شد.",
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
            logger.exception("Failed to retrieve user achievements.")
            return Response(
                {"success": False, "message": "خطا در دریافت دستاوردها و نشان‌ها."},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )


class RecentAchievementsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        try:
            badges = get_recent_user_achievements(
                user_id=request.user.pk,
                limit=request.query_params.get("limit", 3),
            )
            return Response(
                {
                    "success": True,
                    "message": "آخرین نشان‌های دریافت‌شده دریافت شدند.",
                    "count": len(badges),
                    "badges": badges,
                },
                status=status.HTTP_200_OK,
            )
        except ValueError as exc:
            return Response(
                {"success": False, "message": str(exc)},
                status=status.HTTP_400_BAD_REQUEST,
            )
        except Exception:
            logger.exception("Failed to retrieve recent achievements.")
            return Response(
                {"success": False, "message": "خطا در دریافت آخرین نشان‌ها."},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )


class FeaturedAchievementsView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        try:
            featured = set_featured_achievements(
                user_id=request.user.pk,
                badge_ids=request.data.get("badge_ids", []),
            )
            return Response(
                {
                    "success": True,
                    "message": "نشان‌های منتخب پروفایل به‌روزرسانی شدند.",
                    "count": len(featured),
                    "featured": featured,
                },
                status=status.HTTP_200_OK,
            )
        except ValueError as exc:
            return Response(
                {"success": False, "message": str(exc)},
                status=status.HTTP_400_BAD_REQUEST,
            )
        except Exception:
            logger.exception("Failed to update featured achievements.")
            return Response(
                {"success": False, "message": "خطا در به‌روزرسانی نشان‌های منتخب."},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )
