
import api from "./api";

// Get current user preferences
const getPreferences = async () => {
  const response = await api.get("accounts/api/v1/preferences/");

  return response.data;
};

// Update user preferences
const updatePreferences = async (preferencesData) => {
  const response = await api.patch(
    "accounts/api/v1/preferences/",
    preferencesData
  );

  return response.data;
};

const preferencesService = {
  getPreferences,
  updatePreferences,
};

export default preferencesService;