import logging

from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from community.services import (
    create_group,
    create_group_message,
    explore_groups,
    get_community_overview,
    get_friend_requests,
    get_friends,
    get_group_detail,
    get_group_invitations,
    get_group_join_requests,
    get_group_members,
    get_group_messages,
    get_my_groups,
    invite_friend_to_group,
    join_group,
    leave_group,
    remove_friend,
    respond_friend_request,
    respond_group_invitation,
    respond_group_join_request,
    search_users,
    send_friend_request,
    update_group,
    update_group_message,
    delete_group_message,
    update_presence,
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


class CommunityOverviewView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        try:
            return Response(
                {
                    "success": True,
                    "message": "خلاصه ارتباطات اجتماعی دریافت شد.",
                    **get_community_overview(request.user.pk),
                },
                status=status.HTTP_200_OK,
            )
        except Exception as exc:
            return _error_response(exc, fallback_message="خطا در دریافت خلاصه ارتباطات اجتماعی.")


class PresenceHeartbeatView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        try:
            return Response(
                {
                    "success": True,
                    "message": "وضعیت حضور به‌روزرسانی شد.",
                    **update_presence(request.user.pk),
                },
                status=status.HTTP_200_OK,
            )
        except Exception as exc:
            return _error_response(exc, fallback_message="خطا در به‌روزرسانی وضعیت حضور.")


class FriendListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        try:
            result = get_friends(
                request.user.pk,
                search=request.query_params.get("search"),
                online_only=str(request.query_params.get("online_only", "false")).lower() in {"true", "1", "yes"},
                page=request.query_params.get("page", 1),
                page_size=request.query_params.get("page_size", 20),
            )
            return Response(
                {
                    "success": True,
                    "message": "فهرست دوستان با موفقیت دریافت شد.",
                    **result,
                },
                status=status.HTTP_200_OK,
            )
        except Exception as exc:
            return _error_response(exc, fallback_message="خطا در دریافت فهرست دوستان.")


class UserSearchView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        try:
            result = search_users(
                request.user.pk,
                request.query_params.get("q", ""),
                page=request.query_params.get("page", 1),
                page_size=request.query_params.get("page_size", 20),
            )
            return Response(
                {
                    "success": True,
                    "message": "نتایج جست‌وجوی کاربران دریافت شد.",
                    **result,
                },
                status=status.HTTP_200_OK,
            )
        except Exception as exc:
            return _error_response(exc, fallback_message="خطا در جست‌وجوی کاربران.")


class FriendRequestListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        try:
            result = get_friend_requests(request.user.pk)
            return Response(
                {
                    "success": True,
                    "message": "درخواست‌های دوستی دریافت شدند.",
                    **result,
                },
                status=status.HTTP_200_OK,
            )
        except Exception as exc:
            return _error_response(exc, fallback_message="خطا در دریافت درخواست‌های دوستی.")

    def post(self, request):
        try:
            result = send_friend_request(
                request.user.pk,
                request.data.get("identifier"),
            )
            accepted = result["friendship"]["status"] == "accepted"
            return Response(
                {
                    "success": True,
                    "message": "درخواست دوستی پذیرفته شد." if accepted else "درخواست دوستی ارسال شد.",
                    **result,
                },
                status=status.HTTP_200_OK if accepted else status.HTTP_201_CREATED,
            )
        except Exception as exc:
            return _error_response(exc, fallback_message="خطا در ارسال درخواست دوستی.")


class FriendRequestActionView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, request_id, action):
        try:
            result = respond_friend_request(request.user.pk, request_id, action)
            messages = {
                "accept": "درخواست دوستی پذیرفته شد.",
                "reject": "درخواست دوستی رد شد.",
                "cancel": "درخواست دوستی لغو شد.",
            }
            return Response(
                {"success": True, "message": messages[action], **result},
                status=status.HTTP_200_OK,
            )
        except Exception as exc:
            return _error_response(exc, fallback_message="خطا در تغییر وضعیت درخواست دوستی.")


class FriendDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def delete(self, request, friend_id):
        try:
            result = remove_friend(request.user.pk, friend_id)
            return Response(
                {"success": True, "message": "دوستی با موفقیت حذف شد.", **result},
                status=status.HTTP_200_OK,
            )
        except Exception as exc:
            return _error_response(exc, fallback_message="خطا در حذف دوست.")


class GroupListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        try:
            result = get_my_groups(
                request.user.pk,
                page=request.query_params.get("page", 1),
                page_size=request.query_params.get("page_size", 20),
            )
            return Response(
                {"success": True, "message": "گروه‌های شما دریافت شدند.", **result},
                status=status.HTTP_200_OK,
            )
        except Exception as exc:
            return _error_response(exc, fallback_message="خطا در دریافت گروه‌های شما.")

    def post(self, request):
        try:
            group = create_group(request.user.pk, request.data)
            return Response(
                {"success": True, "message": "گروه با موفقیت ایجاد شد.", "group": group},
                status=status.HTTP_201_CREATED,
            )
        except Exception as exc:
            return _error_response(exc, fallback_message="خطا در ایجاد گروه.")


class GroupExploreView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        try:
            result = explore_groups(
                request.user.pk,
                search=request.query_params.get("search"),
                category=request.query_params.get("category", "all"),
                page=request.query_params.get("page", 1),
                page_size=request.query_params.get("page_size", 20),
            )
            return Response(
                {"success": True, "message": "گروه‌های عمومی دریافت شدند.", **result},
                status=status.HTTP_200_OK,
            )
        except Exception as exc:
            return _error_response(exc, fallback_message="خطا در کاوش گروه‌های عمومی.")


class GroupDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, group_id):
        try:
            group = get_group_detail(request.user.pk, group_id)
            return Response(
                {"success": True, "message": "جزئیات گروه دریافت شد.", "group": group},
                status=status.HTTP_200_OK,
            )
        except Exception as exc:
            return _error_response(exc, fallback_message="خطا در دریافت جزئیات گروه.")

    def patch(self, request, group_id):
        try:
            group = update_group(request.user.pk, group_id, request.data)
            return Response(
                {"success": True, "message": "اطلاعات گروه به‌روزرسانی شد.", "group": group},
                status=status.HTTP_200_OK,
            )
        except Exception as exc:
            return _error_response(exc, fallback_message="خطا در ویرایش گروه.")


class GroupJoinView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, group_id):
        try:
            result = join_group(request.user.pk, group_id)
            message = "عضویت شما در گروه ثبت شد." if result["status"] == "active" else "درخواست عضویت شما ارسال شد."
            return Response(
                {"success": True, "message": message, **result},
                status=status.HTTP_200_OK if result["status"] == "active" else status.HTTP_202_ACCEPTED,
            )
        except Exception as exc:
            return _error_response(exc, fallback_message="خطا در عضویت گروه.")


class GroupLeaveView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, group_id):
        try:
            result = leave_group(request.user.pk, group_id)
            return Response(
                {"success": True, "message": "از گروه خارج شدید.", **result},
                status=status.HTTP_200_OK,
            )
        except Exception as exc:
            return _error_response(exc, fallback_message="خطا در خروج از گروه.")


class GroupMemberListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, group_id):
        try:
            result = get_group_members(
                request.user.pk,
                group_id,
                page=request.query_params.get("page", 1),
                page_size=request.query_params.get("page_size", 20),
            )
            return Response(
                {"success": True, "message": "اعضای گروه دریافت شدند.", **result},
                status=status.HTTP_200_OK,
            )
        except Exception as exc:
            return _error_response(exc, fallback_message="خطا در دریافت اعضای گروه.")


class GroupInvitationListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        try:
            result = get_group_invitations(
                request.user.pk,
                page=request.query_params.get("page", 1),
                page_size=request.query_params.get("page_size", 20),
            )
            return Response(
                {"success": True, "message": "دعوت‌نامه‌های گروه دریافت شدند.", **result},
                status=status.HTTP_200_OK,
            )
        except Exception as exc:
            return _error_response(exc, fallback_message="خطا در دریافت دعوت‌نامه‌های گروه.")


class GroupInvitationActionView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, membership_id, action):
        try:
            result = respond_group_invitation(request.user.pk, membership_id, action)
            message = "دعوت گروه پذیرفته شد." if action == "accept" else "دعوت گروه رد شد."
            return Response(
                {"success": True, "message": message, **result},
                status=status.HTTP_200_OK,
            )
        except Exception as exc:
            return _error_response(exc, fallback_message="خطا در پاسخ به دعوت گروه.")


class GroupInvitationCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, group_id):
        try:
            result = invite_friend_to_group(
                request.user.pk,
                group_id,
                request.data.get("friend_id"),
            )
            return Response(
                {"success": True, "message": "دعوت‌نامه گروه ارسال شد.", **result},
                status=status.HTTP_201_CREATED,
            )
        except Exception as exc:
            return _error_response(exc, fallback_message="خطا در ارسال دعوت‌نامه گروه.")


class GroupJoinRequestListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, group_id):
        try:
            result = get_group_join_requests(
                request.user.pk,
                group_id,
                page=request.query_params.get("page", 1),
                page_size=request.query_params.get("page_size", 20),
            )
            return Response(
                {"success": True, "message": "درخواست‌های عضویت دریافت شدند.", **result},
                status=status.HTTP_200_OK,
            )
        except Exception as exc:
            return _error_response(exc, fallback_message="خطا در دریافت درخواست‌های عضویت.")


class GroupJoinRequestActionView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, group_id, membership_id, action):
        try:
            result = respond_group_join_request(
                request.user.pk,
                group_id,
                membership_id,
                action,
            )
            message = "درخواست عضویت پذیرفته شد." if action == "approve" else "درخواست عضویت رد شد."
            return Response(
                {"success": True, "message": message, **result},
                status=status.HTTP_200_OK,
            )
        except Exception as exc:
            return _error_response(exc, fallback_message="خطا در بررسی درخواست عضویت.")


class GroupMessageListCreateView(APIView):
    """List persisted group messages or send a new one."""

    permission_classes = [IsAuthenticated]

    def get(self, request, group_id):
        try:
            result = get_group_messages(
                request.user.pk,
                group_id,
                page=request.query_params.get("page", 1),
                page_size=request.query_params.get("page_size", 30),
            )
            return Response(
                {"success": True, "message": "پیام‌های گروه دریافت شدند.", **result},
                status=status.HTTP_200_OK,
            )
        except Exception as exc:
            return _error_response(exc, fallback_message="خطا در دریافت پیام‌های گروه.")

    def post(self, request, group_id):
        try:
            message = create_group_message(
                request.user.pk,
                group_id,
                request.data.get("body"),
            )
            return Response(
                {"success": True, "message": "پیام با موفقیت ارسال شد.", "chat_message": message},
                status=status.HTTP_201_CREATED,
            )
        except Exception as exc:
            return _error_response(exc, fallback_message="خطا در ارسال پیام گروه.")


class GroupMessageDetailView(APIView):
    """Allow a message author to edit or soft-delete their own message."""

    permission_classes = [IsAuthenticated]

    def patch(self, request, group_id, message_id):
        try:
            message = update_group_message(
                request.user.pk,
                group_id,
                message_id,
                request.data.get("body"),
            )
            return Response(
                {"success": True, "message": "پیام با موفقیت ویرایش شد.", "chat_message": message},
                status=status.HTTP_200_OK,
            )
        except Exception as exc:
            return _error_response(exc, fallback_message="خطا در ویرایش پیام گروه.")

    def delete(self, request, group_id, message_id):
        try:
            result = delete_group_message(
                request.user.pk,
                group_id,
                message_id,
            )
            return Response(
                {"success": True, "message": "پیام با موفقیت حذف شد.", "chat_message": result},
                status=status.HTTP_200_OK,
            )
        except Exception as exc:
            return _error_response(exc, fallback_message="خطا در حذف پیام گروه.")
