import api from "./api";
import { apiUrl } from "./apiRoot";

const leaderboardService = {
  async getGlobal(params = {}) {
    const response = await api.get(apiUrl("/gamification/api/v1/leaderboard/"), { params });
    return response.data;
  },
};

export default leaderboardService;
