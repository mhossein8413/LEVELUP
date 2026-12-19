import api from "./api";

const getApiRoot = () => {
  const baseURL = (api.defaults.baseURL || "").replace(/\/+$/, "");

  return baseURL.replace(
    /\/(?:accounts\/)?api\/v1$/i,
    ""
  );
};

const getGamificationEndpoint = () =>
  `${getApiRoot()}/gamification/api/v1`;

const getGamificationSummary = async () => {
  const response = await api.get(
    `${getGamificationEndpoint()}/summary/`
  );

  return response.data;
};

const getXpTransactions = async (limit = 20) => {
  const response = await api.get(
    `${getGamificationEndpoint()}/transactions/`,
    {
      params: { limit },
    }
  );

  return response.data;
};

const gamificationService = {
  getGamificationSummary,
  getXpTransactions,
};

export default gamificationService;