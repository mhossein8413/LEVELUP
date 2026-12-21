import logging

from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from tracking.focus_sessions import (
    ActiveFocusSessionError,
    cancel_focus_session,
    complete_focus_session,
    get_focus_sessions,
    pause_focus_session,
    resume_focus_session,
    start_focus_session,
)


logger = logging.getLogger(__name__)


class FocusSessionListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        try:
            result = get_focus_sessions(
                user_id=request.user.pk,
                date_value=request.query_params.get("date"),
                page=request.query_params.get("page", 1),
                page_size=request.query_params.get("page_size", 20),
            )
            return Response(
                {
                    "success": True,
                    "message": "سشن‌های تمرکز با موفقیت دریافت شدند.",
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
            logger.exception("Failed to retrieve focus sessions.")
            return Response(
                {
                    "success": False,
                    "message": "خطایی هنگام دریافت سشن‌های تمرکز رخ داد.",
                },
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

    def post(self, request):
        try:
            result = start_focus_session(
                user_id=request.user.pk,
                data=request.data,
            )
            return Response(
                {
                    "success": True,
                    "message": "سشن تمرکز با موفقیت شروع شد.",
                    **result,
                },
                status=status.HTTP_201_CREATED,
            )
        except ActiveFocusSessionError as exc:
            return Response(
                {"success": False, "message": str(exc)},
                status=status.HTTP_409_CONFLICT,
            )
        except ValueError as exc:
            return Response(
                {"success": False, "message": str(exc)},
                status=status.HTTP_400_BAD_REQUEST,
            )
        except PermissionError as exc:
            return Response(
                {"success": False, "message": str(exc)},
                status=status.HTTP_404_NOT_FOUND,
            )
        except Exception:
            logger.exception("Failed to start focus session.")
            return Response(
                {
                    "success": False,
                    "message": "خطایی هنگام شروع سشن تمرکز رخ داد.",
                },
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )


class FocusSessionActionView(APIView):
    permission_classes = [IsAuthenticated]

    ACTIONS = {
        "pause": (pause_focus_session, "سشن تمرکز متوقف شد."),
        "resume": (resume_focus_session, "سشن تمرکز ادامه پیدا کرد."),
        "complete": (complete_focus_session, "سشن تمرکز با موفقیت تکمیل شد."),
        "cancel": (cancel_focus_session, "سشن تمرکز لغو شد."),
    }

    def post(self, request, session_id, action):
        action_handler = self.ACTIONS.get(action)
        if action_handler is None:
            return Response(
                {"success": False, "message": "عملیات درخواستی معتبر نیست."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        service, message = action_handler

        try:
            result = service(
                user_id=request.user.pk,
                session_id=session_id,
            )
            return Response(
                {
                    "success": True,
                    "message": message,
                    **result,
                },
                status=status.HTTP_200_OK,
            )
        except ValueError as exc:
            return Response(
                {"success": False, "message": str(exc)},
                status=status.HTTP_400_BAD_REQUEST,
            )
        except PermissionError as exc:
            return Response(
                {"success": False, "message": str(exc)},
                status=status.HTTP_404_NOT_FOUND,
            )
        except Exception:
            logger.exception(
                "Failed to %s focus session %s.",
                action,
                session_id,
            )
            return Response(
                {
                    "success": False,
                    "message": "خطایی هنگام تغییر وضعیت سشن تمرکز رخ داد.",
                },
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )
