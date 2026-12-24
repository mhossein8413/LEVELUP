import logging

from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from gamification.streak_rescue import (
    accept_streak_rescue_offer,
    complete_streak_rescue_mission,
    create_streak_rescue_offer,
    dismiss_streak_rescue_offer,
    get_streak_rescue_state,
)

logger = logging.getLogger(__name__)


class StreakRescueView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        try:
            result = get_streak_rescue_state(request.user.pk)
            return Response(
                {
                    "success": True,
                    "message": "وضعیت نجات استریک دریافت شد.",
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
            logger.exception("Failed to retrieve streak rescue state.")
            return Response(
                {"success": False, "message": "خطا در بررسی وضعیت نجات استریک."},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

    def post(self, request):
        try:
            rescue = create_streak_rescue_offer(request.user.pk)
            return Response(
                {
                    "success": True,
                    "message": "مأموریت نجات هوشمند ساخته شد. برای فعال‌کردن آن، پذیرشش کن.",
                    "rescue": rescue,
                },
                status=status.HTTP_201_CREATED,
            )
        except ValueError as exc:
            return Response(
                {"success": False, "message": str(exc)},
                status=status.HTTP_400_BAD_REQUEST,
            )
        except Exception:
            logger.exception("Failed to create streak rescue offer.")
            return Response(
                {"success": False, "message": "خطا در ساخت مأموریت نجات استریک."},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )


class StreakRescueActionView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, rescue_id, action):
        try:
            if action == "accept":
                result = accept_streak_rescue_offer(
                    user_id=request.user.pk,
                    rescue_id=rescue_id,
                )
                message = "عادت یک‌روزه و هدف آن خودکار ساخته شد. پس از انجام مأموریت، دکمه تکمیل را بزن."
            elif action == "complete":
                result = complete_streak_rescue_mission(
                    user_id=request.user.pk,
                    rescue_id=rescue_id,
                )
                message = (
                    "مأموریت قبلاً تکمیل شده بود."
                    if result.get("already_completed")
                    else "فعالیت به‌صورت خودکار ثبت شد و زنجیره استمرار به‌روزرسانی شد."
                )
            elif action == "dismiss":
                result = dismiss_streak_rescue_offer(
                    user_id=request.user.pk,
                    rescue_id=rescue_id,
                )
                message = "مأموریت نجات رد شد."
            else:
                return Response(
                    {"success": False, "message": "عملیات درخواستی معتبر نیست."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            return Response(
                {"success": True, "message": message, "rescue": result},
                status=status.HTTP_200_OK,
            )
        except ValueError as exc:
            return Response(
                {"success": False, "message": str(exc)},
                status=status.HTTP_400_BAD_REQUEST,
            )
        except Exception:
            logger.exception("Failed to update streak rescue offer.")
            return Response(
                {"success": False, "message": "خطا در تغییر وضعیت مأموریت نجات."},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )
