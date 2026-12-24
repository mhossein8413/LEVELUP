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

const getStreakRescueState = async () => {
  const response = await api.get(`${getGamificationEndpoint()}/streak-rescue/`);
  return response.data;
};

const createStreakRescueOffer = async () => {
  const response = await api.post(`${getGamificationEndpoint()}/streak-rescue/`, {});
  return response.data;
};

const acceptStreakRescue = async (rescueId) => {
  const response = await api.post(
    `${getGamificationEndpoint()}/streak-rescue/${rescueId}/accept/`,
    {}
  );
  return response.data;
};

const completeStreakRescue = async (rescueId) => {
  const response = await api.post(
    `${getGamificationEndpoint()}/streak-rescue/${rescueId}/complete/`,
    {}
  );
  return response.data;
};

const dismissStreakRescue = async (rescueId) => {
  const response = await api.post(
    `${getGamificationEndpoint()}/streak-rescue/${rescueId}/dismiss/`,
    {}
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
  getStreakRescueState,
  createStreakRescueOffer,
  acceptStreakRescue,
  completeStreakRescue,
  dismissStreakRescue,
  getXpTransactions,
};

export default gamificationService;