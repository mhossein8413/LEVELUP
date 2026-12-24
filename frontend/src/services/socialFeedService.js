import api from "./api";
import { apiUrl } from "./apiRoot";

const ROOT = "/social/api/v1";
const url = (suffix = "") => apiUrl(`${ROOT}/${suffix.replace(/^\/+/, "")}`);

const socialFeedService = {
  async getFeed(params = {}) {
    const response = await api.get(url("feed/"), { params });
    return response.data;
  },
  async getSummary() {
    const response = await api.get(url("summary/"));
    return response.data;
  },
  async createPost(payload) {
    const response = await api.post(url("posts/"), payload);
    return response.data;
  },
  async updatePost(postId, payload) {
    const response = await api.patch(url(`posts/${postId}/`), payload);
    return response.data;
  },
  async deletePost(postId) {
    const response = await api.delete(url(`posts/${postId}/`));
    return response.data;
  },
  async toggleReaction(postId, reactionType) {
    const response = await api.post(url(`posts/${postId}/reactions/`), {
      reaction_type: reactionType,
    });
    return response.data;
  },
  async removeReaction(postId) {
    const response = await api.delete(url(`posts/${postId}/reactions/`));
    return response.data;
  },
  async getComments(postId, params = {}) {
    const response = await api.get(url(`posts/${postId}/comments/`), { params });
    return response.data;
  },
  async createComment(postId, payload) {
    const response = await api.post(url(`posts/${postId}/comments/`), payload);
    return response.data;
  },
  async updateComment(commentId, body) {
    const response = await api.patch(url(`comments/${commentId}/`), { body });
    return response.data;
  },
  async deleteComment(commentId) {
    const response = await api.delete(url(`comments/${commentId}/`));
    return response.data;
  },
};

export default socialFeedService;
