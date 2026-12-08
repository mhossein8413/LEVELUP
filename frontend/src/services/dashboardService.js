
import api from "./api";

const getDashboardEndpoint = () => {
  const baseURL = (api.defaults.baseURL || "").replace(/\/+$/, "");

  // Remove the Accounts API prefix if the shared Axios
  // instance is configured with an app-specific base URL.
  const apiRoot = baseURL.replace(
    /\/(?:accounts\/)?api\/v1$/i,
    ""
  );

  return `${apiRoot}/analytics/api/v1/dashboard/`;
};

const getDashboard = async () => {
  const response = await api.get(getDashboardEndpoint());

  return response.data;
};

const dashboardService = {
  getDashboard,
};

export default dashboardService;
