import api from "./api";
import { apiUrl } from "./apiRoot";

const ROOT = "/challenges/api/v1/challenges/";
const url = (suffix = "") => apiUrl(`${ROOT}${suffix}`);

const challengeService = {
  async getMine(params = {}) {
    const response = await api.get(url("my/"), { params });
    return response.data;
  },
  async explore(params = {}) {
    const response = await api.get(url(), { params });
    return response.data;
  },
  async getDetail(challengeId) {
    const response = await api.get(url(`${challengeId}/`));
    return response.data;
  },
  async create(payload) {
    const response = await api.post(url(), payload);
    return response.data;
  },
  async join(challengeId) {
    const response = await api.post(url(`${challengeId}/join/`));
    return response.data;
  },
  async leave(challengeId) {
    const response = await api.post(url(`${challengeId}/leave/`));
    return response.data;
  },
  async getLeaderboard(challengeId, params = {}) {
    const response = await api.get(url(`${challengeId}/leaderboard/`), { params });
    return response.data;
  },
  async getMessages(challengeId, params = {}) {
    const response = await api.get(url(`${challengeId}/messages/`), { params });
    return response.data;
  },
  async sendMessage(challengeId, body) {
    const response = await api.post(url(`${challengeId}/messages/`), { body });
    return response.data;
  },
  async updateMessage(challengeId, messageId, body) {
    const response = await api.patch(url(`${challengeId}/messages/${messageId}/`), { body });
    return response.data;
  },
  async deleteMessage(challengeId, messageId) {
    const response = await api.delete(url(`${challengeId}/messages/${messageId}/`));
    return response.data;
  },
};

export default challengeService;
