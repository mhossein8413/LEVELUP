
import api from "./api";

// دریافت اطلاعات پروفایل
const getProfile = async () => {
  const response = await api.get("accounts/api/v1/profile/");
  return response.data;
};

// ویرایش اطلاعات پروفایل
const updateProfile = async (profileData) => {
  const response = await api.patch(
    "/accounts/api/v1/profile/",
    profileData
  );

  return response.data;
};

const profileService = {
  getProfile,
  updateProfile,
};

export default profileService;
