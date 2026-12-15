from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework import status

from goals.services import (
    get_active_activity_types,
    get_user_habits,
    create_habit,
    update_habit,
    update_habit_goals,
    get_habit_schedule,
    replace_habit_schedule,
    get_habit_reminders,
    create_habit_reminder,
    update_habit_reminder,
    delete_habit_reminder,
    get_habit_activity_history,
    get_weekly_habit_matrix,
    get_monthly_habit_heatmap,
)

class ActivityTypeListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        category_id = request.query_params.get("category_id")

        try:
            activity_types = get_active_activity_types(
                category_id=category_id
            )

            return Response(
                {
                    "success": True,
                    "message": "فهرست انواع فعالیت با موفقیت دریافت شد.",
                    "activity_types": activity_types,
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

class HabitListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        habit_status = request.query_params.get("status")

        try:
            habits = get_user_habits(
                user_id=request.user.pk,
                status=habit_status,
            )

            return Response(
                {
                    "success": True,
                    "message": "فهرست عادت‌ها با موفقیت دریافت شد.",
                    "habits": habits,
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

    def post(self, request):
        try:
            habit = create_habit(
                user_id=request.user.pk,
                data=request.data,
            )

            return Response(
                {
                    "success": True,
                    "message": "عادت جدید با موفقیت ایجاد شد.",
                    "habit": habit,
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

class HabitDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def patch(self, request, habit_id):
        try:
            habit = update_habit(
                user_id=request.user.pk,
                habit_id=habit_id,
                data=request.data,
            )

            if habit is None:
                return Response(
                    {
                        "success": False,
                        "message": "عادت موردنظر یافت نشد.",
                    },
                    status=status.HTTP_404_NOT_FOUND,
                )

            return Response(
                {
                    "success": True,
                    "message": "عادت با موفقیت ویرایش شد.",
                    "habit": habit,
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

class HabitGoalsUpdateView(APIView):
    permission_classes = [IsAuthenticated]

    def patch(self, request, habit_id):
        try:
            habit = update_habit_goals(
                user_id=request.user.pk,
                habit_id=habit_id,
                data=request.data,
            )

            if habit is None:
                return Response(
                    {
                        "success": False,
                        "message": "عادت موردنظر یافت نشد.",
                    },
                    status=status.HTTP_404_NOT_FOUND,
                )

            return Response(
                {
                    "success": True,
                    "message": "هدف‌های عادت با موفقیت به‌روزرسانی شدند.",
                    "habit": habit,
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

class HabitScheduleView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, habit_id):
        try:
            schedule = get_habit_schedule(
                user_id=request.user.pk,
                habit_id=habit_id,
            )

            if schedule is None:
                return Response(
                    {
                        "success": False,
                        "message": "عادت موردنظر یافت نشد.",
                    },
                    status=status.HTTP_404_NOT_FOUND,
                )

            return Response(
                {
                    "success": True,
                    "message": "برنامه هفتگی با موفقیت دریافت شد.",
                    "schedule": schedule,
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

    def put(self, request, habit_id):
        try:
            schedule = replace_habit_schedule(
                user_id=request.user.pk,
                habit_id=habit_id,
                data=request.data,
            )

            if schedule is None:
                return Response(
                    {
                        "success": False,
                        "message": "عادت موردنظر یافت نشد.",
                    },
                    status=status.HTTP_404_NOT_FOUND,
                )

            return Response(
                {
                    "success": True,
                    "message": "برنامه هفتگی با موفقیت ذخیره شد.",
                    "schedule": schedule,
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

class HabitReminderListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, habit_id):
        try:
            reminders = get_habit_reminders(
                user_id=request.user.pk,
                habit_id=habit_id,
            )

            if reminders is None:
                return Response(
                    {
                        "success": False,
                        "message": "عادت موردنظر یافت نشد.",
                    },
                    status=status.HTTP_404_NOT_FOUND,
                )

            return Response(
                {
                    "success": True,
                    "message": "یادآورها با موفقیت دریافت شدند.",
                    "data": reminders,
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

    def post(self, request, habit_id):
        try:
            reminder = create_habit_reminder(
                user_id=request.user.pk,
                habit_id=habit_id,
                data=request.data,
            )

            if reminder is None:
                return Response(
                    {
                        "success": False,
                        "message": "عادت موردنظر یافت نشد.",
                    },
                    status=status.HTTP_404_NOT_FOUND,
                )

            return Response(
                {
                    "success": True,
                    "message": "یادآور با موفقیت ایجاد شد.",
                    "reminder": reminder,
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


class HabitReminderDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def patch(self, request, habit_id, reminder_id):
        try:
            reminder = update_habit_reminder(
                user_id=request.user.pk,
                habit_id=habit_id,
                reminder_id=reminder_id,
                data=request.data,
            )

            if reminder is None:
                return Response(
                    {
                        "success": False,
                        "message": "یادآور موردنظر یافت نشد.",
                    },
                    status=status.HTTP_404_NOT_FOUND,
                )

            return Response(
                {
                    "success": True,
                    "message": "یادآور با موفقیت ویرایش شد.",
                    "reminder": reminder,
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

    def delete(self, request, habit_id, reminder_id):
        try:
            deleted = delete_habit_reminder(
                user_id=request.user.pk,
                habit_id=habit_id,
                reminder_id=reminder_id,
            )

            if not deleted:
                return Response(
                    {
                        "success": False,
                        "message": "یادآور موردنظر یافت نشد.",
                    },
                    status=status.HTTP_404_NOT_FOUND,
                )

            return Response(
                {
                    "success": True,
                    "message": "یادآور با موفقیت حذف شد.",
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

class HabitActivityHistoryView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, habit_id):
        try:
            history = get_habit_activity_history(
                user_id=request.user.pk,
                habit_id=habit_id,
                page=request.query_params.get("page", 1),
                page_size=request.query_params.get("page_size", 10),
                date_from=request.query_params.get("date_from"),
                date_to=request.query_params.get("date_to"),
                activity_status=request.query_params.get("status"),
                verification_status=request.query_params.get(
                    "verification_status"
                ),
            )

            if history is None:
                return Response(
                    {
                        "success": False,
                        "message": "عادت موردنظر یافت نشد.",
                    },
                    status=status.HTTP_404_NOT_FOUND,
                )

            return Response(
                {
                    "success": True,
                    "message": "تاریخچه فعالیت‌ها با موفقیت دریافت شد.",
                    "data": history,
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

class WeeklyHabitMatrixView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        try:
            matrix = get_weekly_habit_matrix(
                user_id=request.user.pk,
                week_of=request.query_params.get("week_of"),
            )

            return Response(
                {
                    "success": True,
                    "message": "ماتریس هفتگی با موفقیت دریافت شد.",
                    "data": matrix,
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

class MonthlyHabitHeatmapView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        try:
            heatmap = get_monthly_habit_heatmap(
                user_id=request.user.pk,
                month=request.query_params.get("month"),
            )

            return Response(
                {
                    "success": True,
                    "message": "تقویم پیشرفت ماهانه با موفقیت دریافت شد.",
                    "data": heatmap,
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