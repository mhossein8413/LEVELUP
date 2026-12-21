import logging

from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from social_feed.services import (
    create_post,
    create_post_comment,
    delete_post,
    delete_post_comment,
    get_feed,
    get_post,
    get_post_comments,
    get_social_summary,
    remove_post_reaction,
    toggle_post_reaction,
    update_post,
    update_post_comment,
)


logger = logging.getLogger(__name__)


def _error_response(exc, *, fallback_message):
    if isinstance(exc, ValueError):
        code = status.HTTP_400_BAD_REQUEST
    elif isinstance(exc, LookupError):
        code = status.HTTP_404_NOT_FOUND
    elif isinstance(exc, PermissionError):
        code = status.HTTP_403_FORBIDDEN
    else:
        logger.exception(fallback_message)
        return Response(
            {"success": False, "message": fallback_message},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )

    return Response(
        {"success": False, "message": str(exc)},
        status=code,
    )


class SocialFeedView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        try:
            result = get_feed(
                request.user.pk,
                feed_filter=request.query_params.get("filter", "all"),
                page=request.query_params.get("page", 1),
                page_size=request.query_params.get("page_size", 20),
            )
            return Response(
                {"success": True, "message": "جریان اجتماعی دریافت شد.", **result},
                status=status.HTTP_200_OK,
            )
        except Exception as exc:
            return _error_response(exc, fallback_message="خطا در دریافت جریان اجتماعی.")


class SocialSummaryView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        try:
            result = get_social_summary(request.user.pk)
            return Response(
                {"success": True, "message": "خلاصه جریان اجتماعی دریافت شد.", **result},
                status=status.HTTP_200_OK,
            )
        except Exception as exc:
            return _error_response(exc, fallback_message="خطا در دریافت خلاصه جریان اجتماعی.")


class SocialPostListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        try:
            result = get_feed(
                request.user.pk,
                feed_filter=request.query_params.get("filter", "all"),
                page=request.query_params.get("page", 1),
                page_size=request.query_params.get("page_size", 20),
            )
            return Response(
                {"success": True, "message": "پست‌ها دریافت شدند.", **result},
                status=status.HTTP_200_OK,
            )
        except Exception as exc:
            return _error_response(exc, fallback_message="خطا در دریافت پست‌ها.")

    def post(self, request):
        try:
            post = create_post(request.user.pk, request.data)
            return Response(
                {"success": True, "message": "پست با موفقیت منتشر شد.", "post": post},
                status=status.HTTP_201_CREATED,
            )
        except Exception as exc:
            return _error_response(exc, fallback_message="خطا در انتشار پست.")


class SocialPostDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, post_id):
        try:
            post = get_post(request.user.pk, post_id)
            return Response(
                {"success": True, "message": "جزئیات پست دریافت شد.", "post": post},
                status=status.HTTP_200_OK,
            )
        except Exception as exc:
            return _error_response(exc, fallback_message="خطا در دریافت پست.")

    def patch(self, request, post_id):
        try:
            post = update_post(request.user.pk, post_id, request.data)
            return Response(
                {"success": True, "message": "پست به‌روزرسانی شد.", "post": post},
                status=status.HTTP_200_OK,
            )
        except Exception as exc:
            return _error_response(exc, fallback_message="خطا در ویرایش پست.")

    def delete(self, request, post_id):
        try:
            result = delete_post(request.user.pk, post_id)
            return Response(
                {"success": True, "message": "پست حذف شد.", **result},
                status=status.HTTP_200_OK,
            )
        except Exception as exc:
            return _error_response(exc, fallback_message="خطا در حذف پست.")


class SocialPostReactionView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, post_id):
        try:
            result = toggle_post_reaction(
                request.user.pk,
                post_id,
                request.data.get("reaction_type"),
            )
            messages = {
                "created": "واکنش شما ثبت شد.",
                "updated": "واکنش شما تغییر کرد.",
                "removed": "واکنش شما برداشته شد.",
            }
            return Response(
                {"success": True, "message": messages[result["action"]], **result},
                status=status.HTTP_200_OK,
            )
        except Exception as exc:
            return _error_response(exc, fallback_message="خطا در ثبت واکنش.")

    def delete(self, request, post_id):
        try:
            result = remove_post_reaction(request.user.pk, post_id)
            return Response(
                {
                    "success": True,
                    "message": "واکنش شما برداشته شد." if result["action"] == "removed" else "واکنشی برای حذف ثبت نشده بود.",
                    **result,
                },
                status=status.HTTP_200_OK,
            )
        except Exception as exc:
            return _error_response(exc, fallback_message="خطا در حذف واکنش.")


class SocialPostCommentListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, post_id):
        try:
            result = get_post_comments(
                request.user.pk,
                post_id,
                page=request.query_params.get("page", 1),
                page_size=request.query_params.get("page_size", 30),
            )
            return Response(
                {"success": True, "message": "دیدگاه‌های پست دریافت شدند.", **result},
                status=status.HTTP_200_OK,
            )
        except Exception as exc:
            return _error_response(exc, fallback_message="خطا در دریافت دیدگاه‌ها.")

    def post(self, request, post_id):
        try:
            comment = create_post_comment(
                request.user.pk,
                post_id,
                request.data.get("body"),
                request.data.get("parent_comment_id"),
            )
            return Response(
                {"success": True, "message": "دیدگاه با موفقیت ثبت شد.", "comment": comment},
                status=status.HTTP_201_CREATED,
            )
        except Exception as exc:
            return _error_response(exc, fallback_message="خطا در ثبت دیدگاه.")


class SocialCommentDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def patch(self, request, comment_id):
        try:
            comment = update_post_comment(
                request.user.pk,
                comment_id,
                request.data.get("body"),
            )
            return Response(
                {"success": True, "message": "دیدگاه ویرایش شد.", "comment": comment},
                status=status.HTTP_200_OK,
            )
        except Exception as exc:
            return _error_response(exc, fallback_message="خطا در ویرایش دیدگاه.")

    def delete(self, request, comment_id):
        try:
            result = delete_post_comment(request.user.pk, comment_id)
            return Response(
                {"success": True, "message": "دیدگاه حذف شد.", **result},
                status=status.HTTP_200_OK,
            )
        except Exception as exc:
            return _error_response(exc, fallback_message="خطا در حذف دیدگاه.")
