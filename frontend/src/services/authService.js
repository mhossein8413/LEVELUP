import api from "./api";

const login = async (identifier, password) => {
  const response = await api.post("accounts/api/v1/login/", {
    identifier,
    password,
  });

  return response.data;
};

const register = async (userData) => {
  const response = await api.post("accounts/api/v1/register/", userData);

  return response.data;
};

const refresh = async (refreshToken) => {
  const response = await api.post("accounts/api/v1/refresh/", {
    refresh: refreshToken,
  });

  return response.data;
};

const checkUsernameAvailability = async (username) => {
  const response = await api.get("accounts/api/v1/username-availability/", {
    params: {
      username,
    },
  });

  return response.data;
};

const authService = {
  login,
  register,
  refresh,
  checkUsernameAvailability
};

export default authService;
