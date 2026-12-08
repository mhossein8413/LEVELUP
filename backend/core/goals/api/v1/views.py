from rest_framework.views import APIView
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework import status

from goals.services import (
    get_active_activity_types,
    get_user_habits,
    create_habit,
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