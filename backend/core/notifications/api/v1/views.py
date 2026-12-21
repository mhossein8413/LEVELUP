import logging

from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from notifications.services import (
    get_notifications,
    get_unread_notification_count,
    mark_all_notifications_as_read,
    mark_notification_as_read,
)


logger = logging.getLogger(__name__)


def _parse_boolean_query(value, field_name):
    if value is None:
        return False

    normalized = str(value).strip().lower()
    if normalized in {"true", "1", "yes"}:
        return True
    if normalized in {"false", "0", "no", ""}:
        return False

    raise ValueError(f"مقدار {field_name} باید true یا false باشد.")


class NotificationListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        try:
            unread_only = _parse_boolean_query(
                request.query_params.get("unread_only"),
                "unread_only",
            )
            result = get_notifications(
                user_id=request.user.pk,
                page=request.query_params.get("page", 1),
                page_size=request.query_params.get("page_size", 20),
                unread_only=unread_only,
            )
            return Response(
                {
                    "success": True,
                    "message": "فهرست اعلان‌ها با موفقیت دریافت شد.",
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
            logger.exception("Failed to retrieve notifications.")
            return Response(
                {"success": False, "message": "خطا در دریافت اعلان‌ها."},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )


class NotificationUnreadCountView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        try:
            result = get_unread_notification_count(request.user.pk)
            return Response(
                {
                    "success": True,
                    "message": "تعداد اعلان‌های خوانده‌نشده دریافت شد.",
                    **result,
                },
                status=status.HTTP_200_OK,
            )
        except Exception:
            logger.exception("Failed to retrieve unread notification count.")
            return Response(
                {"success": False, "message": "خطا در دریافت تعداد اعلان‌ها."},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )


class NotificationReadView(APIView):
    permission_classes = [IsAuthenticated]

    def patch(self, request, notification_id):
        try:
            notification = mark_notification_as_read(
                user_id=request.user.pk,
                notification_id=notification_id,
            )
            return Response(
                {
                    "success": True,
                    "message": "اعلان به‌عنوان خوانده‌شده ثبت شد.",
                    "notification": notification,
                },
                status=status.HTTP_200_OK,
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
            logger.exception("Failed to mark notification as read.")
            return Response(
                {"success": False, "message": "خطا در تغییر وضعیت اعلان."},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )


class NotificationReadAllView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        try:
            result = mark_all_notifications_as_read(request.user.pk)
            return Response(
                {
                    "success": True,
                    "message": "همه اعلان‌ها به‌عنوان خوانده‌شده ثبت شدند.",
                    **result,
                },
                status=status.HTTP_200_OK,
            )
        except Exception:
            logger.exception("Failed to mark all notifications as read.")
            return Response(
                {"success": False, "message": "خطا در به‌روزرسانی اعلان‌ها."},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )
