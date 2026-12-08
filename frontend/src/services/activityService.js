
import api from "./api";

const getTrackingEndpoint = () => {
  const baseURL = (api.defaults.baseURL || "").replace(/\/+$/, "");

  const apiRoot = baseURL.replace(
    /\/(?:accounts\/)?api\/v1$/i,
    ""
  );

  return `${apiRoot}/atracking/api/v1/activities/`;
};

const createActivity = async (activityData) => {
  const response = await api.post(
    getTrackingEndpoint(),
    activityData
  );

  return response.data;
};

const activityService = {
  createActivity,
};

export default activityService;
