from rest_framework import serializers


class OptionalPositiveIntegerField(serializers.IntegerField):
    """
    Accept an empty string as None.
    This is needed for optional form fields.
    """

    def to_internal_value(self, data):
        if data in (None, ""):
            return None

        return super().to_internal_value(data)


class ChallengeCreateSerializer(serializers.Serializer):

    title = serializers.CharField(
        max_length=200,
        trim_whitespace=True,
    )

    description = serializers.CharField(
        required=False,
        allow_blank=True,
        allow_null=True,
        default="",
    )

    category_id = serializers.UUIDField()

    visibility = serializers.ChoiceField(
        choices=[
            "public",
            "private",
            "invite_only",
        ],
        default="public",
    )

    competition_mode = serializers.ChoiceField(
        choices=[
            "individual",
        ],
        default="individual",
    )

    difficulty_level = serializers.ChoiceField(
        choices=[
            "easy",
            "medium",
            "advanced",
            "challenging",
        ],
        default="medium",
    )

    reward_xp = serializers.IntegerField(
        min_value=0,
        max_value=2147483647,
        default=0,
    )

    start_at = serializers.CharField(
        trim_whitespace=True,
        max_length=64,
    )

    end_at = serializers.CharField(
        trim_whitespace=True,
        max_length=64,
    )

    join_deadline = serializers.CharField(
        trim_whitespace=True,
        max_length=64,
    )

    max_participants = OptionalPositiveIntegerField(
        required=False,
        allow_null=True,
        min_value=1,
        max_value=2147483647,
        default=None,
    )