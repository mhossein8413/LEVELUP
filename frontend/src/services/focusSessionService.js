import api from "./api";
import { apiUrl } from "./apiRoot";

const ROOT = "/atracking/api/v1/focus/sessions/";
const url = (suffix = "") => apiUrl(`${ROOT}${suffix}`);

const focusSessionService = {
  async getSessions(params = {}) {
    const response = await api.get(url(), { params });
    return response.data;
  },
  async start(payload) {
    const response = await api.post(url(), payload);
    return response.data;
  },
  async action(sessionId, action) {
    const response = await api.post(url(`${sessionId}/${action}/`));
    return response.data;
  },
};

export default focusSessionService;
