import api from "./api";

const getApiRoot = () => {
  const baseURL = (api.defaults.baseURL || "").replace(/\/+$/, "");

  return baseURL.replace(
    /\/(?:accounts\/)?api\/v1$/i,
    ""
  );
};

const endpoint = (path) => `${getApiRoot()}${path}`;

const HABITS_URL = "/goals/api/v1/habits/";
const ACTIVITY_TYPES_URL = "/goals/api/v1/activity-types/";

const goalsService = {
  // Activity types
  async getActivityTypes() {
    const response = await api.get(
      endpoint(ACTIVITY_TYPES_URL)
    );
    return response.data;
  },

  // Habits
  async getHabits() {
    const response = await api.get(
      endpoint(HABITS_URL)
    );
    return response.data;
  },

  async createHabit(payload) {
    const response = await api.post(
      endpoint(HABITS_URL),
      payload
    );
    return response.data;
  },

  async updateHabit(habitId, payload) {
    const response = await api.patch(
      endpoint(`${HABITS_URL}${habitId}/`),
      payload
    );
    return response.data;
  },

  async updateHabitGoals(habitId, payload) {
    const response = await api.patch(
      endpoint(`${HABITS_URL}${habitId}/goals/`),
      payload
    );
    return response.data;
  },

  // Weekly schedules
  async getHabitSchedule(habitId) {
    const response = await api.get(
      endpoint(`${HABITS_URL}${habitId}/schedule/`)
    );
    return response.data;
  },

  async replaceHabitSchedule(habitId, payload) {
    const response = await api.put(
      endpoint(`${HABITS_URL}${habitId}/schedule/`),
      payload
    );
    return response.data;
  },

  // Reminders
  async getHabitReminders(habitId) {
    const response = await api.get(
      endpoint(`${HABITS_URL}${habitId}/reminders/`)
    );
    return response.data;
  },

  async createHabitReminder(habitId, payload) {
    const response = await api.post(
      endpoint(`${HABITS_URL}${habitId}/reminders/`),
      payload
    );
    return response.data;
  },

  async updateHabitReminder(habitId, reminderId, payload) {
    const response = await api.patch(
      endpoint(`${HABITS_URL}${habitId}/reminders/${reminderId}/`),
      payload
    );
    return response.data;
  },

  async deleteHabitReminder(habitId, reminderId) {
    const response = await api.delete(
      endpoint(`${HABITS_URL}${habitId}/reminders/${reminderId}/`)
    );
    return response.data;
  },

  // Activity history
  async getHabitActivityHistory(habitId, params = {}) {
    const response = await api.get(
      endpoint(`${HABITS_URL}${habitId}/activities/`),
      { params }
    );
    return response.data;
  },

  // Weekly matrix
  async getWeeklyMatrix(params = {}) {
    const response = await api.get(
      endpoint(`${HABITS_URL}weekly-matrix/`),
      { params }
    );
    return response.data;
  },

  // Monthly heatmap
  async getMonthlyHeatmap(params = {}) {
    const response = await api.get(
      endpoint(`${HABITS_URL}monthly-heatmap/`),
      { params }
    );
    return response.data;
  },
};

export default goalsService;
