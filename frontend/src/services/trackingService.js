import api from "./api";

const getApiRoot = () => {
  const baseURL = (api.defaults.baseURL || "").replace(/\/+$/, "");

  return baseURL.replace(
    /\/(?:accounts\/)?api\/v1$/i,
    ""
  );
};

const endpoint = (path) => `${getApiRoot()}${path}`;

const ACTIVITY_URL = "/atracking/api/v1/activities/";

const trackingService = {
  async createActivityRecord(payload) {
    const response = await api.post(
      endpoint(ACTIVITY_URL),
      payload
    );

    if (!response.data?.success) {
      throw new Error(
        response.data?.message ||
        "ثبت فعالیت انجام نشد."
      );
    }

    return response.data;
  },
};

export default trackingService;