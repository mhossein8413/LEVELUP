
import axios from "axios";
import { useAuthStore } from "../stores/authStore";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
  timeout: 15000,
});

// Prevent multiple simultaneous refresh requests
let refreshPromise = null;

// Attach access token to requests
api.interceptors.request.use(
  (config) => {
    const accessToken = useAuthStore.getState().accessToken;

    if (accessToken) {
      config.headers.Authorization = `Bearer ${accessToken}`;
    }

    return config;
  },
  (error) => Promise.reject(error)
);

// Handle expired access tokens
api.interceptors.response.use(
  (response) => response,

  async (error) => {
    const originalRequest = error.config;

    if (error.response?.status !== 401 || !originalRequest) {
      return Promise.reject(error);
    }

    // Do not refresh after login or refresh endpoint failures
    const requestUrl = originalRequest.url || "";

    if (
      requestUrl.includes("accounts/api/v1/login/") ||
      requestUrl.includes("accounts/api/v1/refresh/")
    ) {
      return Promise.reject(error);
    }

    // Prevent infinite retry loops
    if (originalRequest._retry) {
      useAuthStore.getState().clearAuth();
      return Promise.reject(error);
    }

    const refreshToken = useAuthStore.getState().refreshToken;

    if (!refreshToken) {
      useAuthStore.getState().clearAuth();
      return Promise.reject(error);
    }

    originalRequest._retry = true;

    try {
      // Share one refresh request between concurrent API failures
      if (!refreshPromise) {
        const baseURL = api.defaults.baseURL.replace(/\/+$/, "");

        refreshPromise = axios
          .post(
            `${baseURL}/accounts/api/v1/refresh/`,
            { refresh: refreshToken },
            {
              headers: {
                "Content-Type": "application/json",
              },
              timeout: 15000,
            }
          )
          .then((response) => {
            const data = response.data;

            if (!data.success || !data.tokens?.access) {
              throw new Error("Token refresh failed");
            }

            useAuthStore.getState().setTokens(data.tokens);

            return data.tokens.access;
          })
          .catch((refreshError) => {
            useAuthStore.getState().clearAuth();
            throw refreshError;
          })
          .finally(() => {
            refreshPromise = null;
          });
      }

      const newAccessToken = await refreshPromise;

      originalRequest.headers.Authorization =
        `Bearer ${newAccessToken}`;

      // Retry the original request
      return api(originalRequest);

    } catch (refreshError) {
      return Promise.reject(refreshError);
    }
  }
);

export default api;