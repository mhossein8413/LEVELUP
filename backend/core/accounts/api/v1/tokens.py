from rest_framework_simplejwt.tokens import RefreshToken


def create_jwt_tokens(user):
    """
    Generate Access and Refresh tokens for a user.
    """

    refresh = RefreshToken.for_user(user)

    return {
        "refresh": str(refresh),
        "access": str(refresh.access_token),
    }