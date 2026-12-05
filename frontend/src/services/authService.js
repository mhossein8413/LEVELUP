
import api from "./api";

const login = async (identifier, password) => {
  const response = await api.post("accounts/api/v1/login/", {
    identifier,
    password,
  });

  return response.data;
};

const refresh = async (refreshToken) => {
  const response = await api.post("accounts/api/v1/refresh/", {
    refresh: refreshToken,
  });

  return response.data;
};

const authService = {
  login,
  refresh,
};

export default authService;
