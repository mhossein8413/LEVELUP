import logging
from uuid import uuid4

from django.conf import settings
from django.core.files.storage import default_storage
from django.db import connection, transaction
from rest_framework import status
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

logger = logging.getLogger(__name__)
MAX_AVATAR_BYTES = 5 * 1024 * 1024


def _avatar_extension(uploaded_file):
    """Detect supported image formats from their file signature, not filename."""
    header = uploaded_file.read(16)
    uploaded_file.seek(0)

    if header.startswith(b"\x89PNG\r\n\x1a\n"):
        return ".png"
    if header.startswith(b"\xff\xd8\xff"):
        return ".jpg"
    if len(header) >= 12 and header[:4] == b"RIFF" and header[8:12] == b"WEBP":
        return ".webp"
    return None


def _delete_previous_avatar(value):
    if not value:
        return
    candidate = str(value).strip().replace("\\", "/")
    if candidate.startswith(("http://", "https://", "data:")):
        return
    candidate = candidate.lstrip("/")
    media_prefix = str(settings.MEDIA_URL or "media/").strip("/") + "/"
    if candidate.startswith(media_prefix):
        candidate = candidate[len(media_prefix):]
    if not candidate.startswith("avatars/") or candidate == "avatars/default-avatar.png":
        return
    try:
        default_storage.delete(candidate)
    except Exception:
        logger.exception("Could not delete the previous profile avatar: %s", candidate)


class ProfileAvatarView(APIView):
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request):
        uploaded_file = request.FILES.get("avatar")
        if uploaded_file is None:
            return Response(
                {"success": False, "message": "فایل تصویر با نام avatar ارسال نشده است."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if uploaded_file.size <= 0 or uploaded_file.size > MAX_AVATAR_BYTES:
            return Response(
                {"success": False, "message": "حجم تصویر باید بیشتر از صفر و حداکثر ۵ مگابایت باشد."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        extension = _avatar_extension(uploaded_file)
        if extension is None:
            return Response(
                {"success": False, "message": "فرمت تصویر باید PNG، JPG یا WEBP باشد."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user_id = str(request.user.pk)
        saved_path = None
        try:
            with transaction.atomic():
                with connection.cursor() as cursor:
                    cursor.execute(
                        "SELECT avatar_url FROM public.user_profiles WHERE user_id = %s FOR UPDATE",
                        [user_id],
                    )
                    current = cursor.fetchone()
                if current is None:
                    return Response(
                        {"success": False, "message": "پروفایل کاربر پیدا نشد."},
                        status=status.HTTP_404_NOT_FOUND,
                    )

                previous_avatar = current[0]
                storage_name = f"avatars/{user_id}/{uuid4().hex}{extension}"
                saved_path = default_storage.save(storage_name, uploaded_file)

                with connection.cursor() as cursor:
                    cursor.execute(
                        """
                        UPDATE public.user_profiles
                        SET avatar_url = %s,
                            updated_at = NOW()
                        WHERE user_id = %s
                        RETURNING display_name, avatar_url, bio, timezone,
                                  created_at, updated_at
                        """,
                        [saved_path, user_id],
                    )
                    row = cursor.fetchone()

                if row is None:
                    raise ValueError("پروفایل کاربر پیدا نشد.")

                transaction.on_commit(
                    lambda old=previous_avatar: _delete_previous_avatar(old)
                )

            profile = {
                "display_name": row[0],
                "avatar_url": row[1],
                "bio": row[2],
                "timezone": row[3],
                "created_at": row[4],
                "updated_at": row[5],
            }
            return Response(
                {
                    "success": True,
                    "message": "عکس پروفایل با موفقیت به‌روزرسانی شد.",
                    "profile": profile,
                },
                status=status.HTTP_200_OK,
            )
        except Exception:
            if saved_path:
                try:
                    default_storage.delete(saved_path)
                except Exception:
                    logger.exception("Could not clean up an incomplete avatar upload.")
            logger.exception("Profile avatar upload failed.")
            return Response(
                {"success": False, "message": "خطایی هنگام بارگذاری عکس پروفایل رخ داد."},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )
