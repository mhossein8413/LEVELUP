import api from "./api";
import { getApiRoot } from "./apiRoot";

const realtimeService = {
  async createTicket() {
    const response = await api.post(
      `${getApiRoot()}/accounts/api/v1/realtime-ticket/`
    );
    if (!response.data?.success || !response.data?.ticket) {
      throw new Error(response.data?.message || "صدور مجوز اتصال چت ناموفق بود.");
    }
    return response.data;
  },

  createSocket(path, ticket) {
    const root = getApiRoot();
    const socketBase = root
      .replace(/^https:/i, "wss:")
      .replace(/^http:/i, "ws:");
    return new WebSocket(
      `${socketBase}${path}`,
      ["levelup-chat-v1", `ticket.${ticket}`]
    );
  },
};

export default realtimeService;
