from django.urls import path

from .views import (
    SocialFeedView,
    SocialSummaryView,
    SocialPostListCreateView,
    SocialPostDetailView,
    SocialPostReactionView,
    SocialPostCommentListCreateView,
    SocialCommentDetailView,
)


urlpatterns = [
    path("feed/", SocialFeedView.as_view(), name="social-feed"),
    path("summary/", SocialSummaryView.as_view(), name="social-summary"),
    path("posts/", SocialPostListCreateView.as_view(), name="social-post-list-create"),
    path("posts/<uuid:post_id>/", SocialPostDetailView.as_view(), name="social-post-detail"),
    path("posts/<uuid:post_id>/reactions/", SocialPostReactionView.as_view(), name="social-post-reactions"),
    path("posts/<uuid:post_id>/comments/", SocialPostCommentListCreateView.as_view(), name="social-post-comments"),
    path("comments/<uuid:comment_id>/", SocialCommentDetailView.as_view(), name="social-comment-detail"),
]
