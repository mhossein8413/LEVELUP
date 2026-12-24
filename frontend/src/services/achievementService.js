import api from "./api";
import { apiUrl } from "./apiRoot";

const ROOT = "/gamification/api/v1/achievements";
const url = (suffix = "") => apiUrl(`${ROOT}/${suffix.replace(/^\/+/, "")}`);

const achievementService = {
  async getAchievements(params = {}) {
    const response = await api.get(url(), { params });
    return response.data;
  },
  async getRecent(params = {}) {
    const response = await api.get(url("recent/"), { params });
    return response.data;
  },
  async setFeatured(badgeIds) {
    const response = await api.post(url("featured/"), { badge_ids: badgeIds });
    return response.data;
  },
};

export default achievementService;
