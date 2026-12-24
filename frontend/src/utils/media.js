import api from "../services/api";

/** Resolve stored Django MEDIA paths against the backend origin. */
export function getMediaUrl(value) {
  if (!value || typeof value !== "string") return "";

  const trimmed = value.trim();
  if (!trimmed) return "";
  if (/^(https?:)?\/\//i.test(trimmed) || trimmed.startsWith("data:")) {
    return trimmed;
  }

  let origin = window.location.origin;
  try {
    origin = new URL(api.defaults.baseURL || window.location.origin, window.location.origin).origin;
  } catch {
    // Keep the frontend origin as a safe fallback.
  }

  let path = trimmed.replace(/\\/g, "/");
  if (path.startsWith("/media/")) {
    return `${origin}${path}`;
  }
  if (path.startsWith("media/")) {
    path = `/${path}`;
  } else {
    path = `/media/${path.replace(/^\/+/, "")}`;
  }

  return `${origin}${path}`;
}
