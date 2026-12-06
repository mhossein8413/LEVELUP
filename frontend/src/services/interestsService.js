
import api from "./api";

// Get all active categories from database
const getCategories = async () => {
  const response = await api.get("accounts/api/v1/categories/");
  return response.data;
};

// Get current user's selected interests
const getUserInterests = async () => {
  const response = await api.get("accounts/api/v1/interests/");
  return response.data;
};

// Save or replace user's interests
const saveUserInterests = async (categoryIds) => {
  const response = await api.put("accounts/api/v1/interests/", {
    category_ids: categoryIds,
  });

  return response.data;
};

const interestsService = {
  getCategories,
  getUserInterests,
  saveUserInterests,
};

export default interestsService;
