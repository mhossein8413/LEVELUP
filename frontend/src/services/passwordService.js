import api from "./api";

const changePassword = async (passwordData) => {
  const response = await api.post(
    "/change-password/",
    passwordData
  );

  return response.data;
};

const passwordService = {
  changePassword,
};

export default passwordService;