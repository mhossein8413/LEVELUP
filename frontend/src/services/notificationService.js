import api from "./api";
import { apiUrl } from "./apiRoot";

const ROOT = "/notifications/api/v1/notifications/";
const url = (suffix = "") => apiUrl(`${ROOT}${suffix}`);

const notificationService = {
  async getList(params = {}) {
    const response = await api.get(url(), { params });
    return response.data;
  },
  async getUnreadCount() {
    const response = await api.get(url("unread-count/"));
    return response.data;
  },
  async markRead(notificationId) {
    const response = await api.patch(url(`${notificationId}/read/`));
    return response.data;
  },
  async markAllRead() {
    const response = await api.post(url("read-all/"));
    return response.data;
  },
};

export default notificationService;
