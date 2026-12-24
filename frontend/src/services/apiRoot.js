import api from "./api";

export function getApiRoot() {
  const baseURL = (api.defaults.baseURL || "").replace(/\/+$/, "");
  return baseURL.replace(/\/(?:accounts\/)?api\/v1$/i, "");
}

export function apiUrl(path) {
  return `${getApiRoot()}${path.startsWith("/") ? path : `/${path}`}`;
}

export default getApiRoot;
