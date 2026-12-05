import { create } from "zustand";

const REFRESH_TOKEN_KEY = "levelup_refresh_token";
const USER_KEY = "levelup_user";

// Read persisted session data safely
function readStorage(key) {
  try {
    const value = sessionStorage.getItem(key);
    return value ? JSON.parse(value) : null;
  } catch {
    return null;
  }
}

function saveStorage(key, value) {
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage may be unavailable in restricted browser contexts.
  }
}

function removeStorage(key) {
  try {
    sessionStorage.removeItem(key);
  } catch {
    // Ignore storage cleanup errors.
  }
}

const initialRefreshToken = readStorage(REFRESH_TOKEN_KEY);
const initialUser = readStorage(USER_KEY);

export const useAuthStore = create((set) => ({
  // State
  user: initialUser,
  accessToken: null,
  refreshToken: initialRefreshToken,
  isAuthenticated: Boolean(initialRefreshToken),
  isInitialized: false,

  // Save successful login session
  setSession: ({ user, tokens }) => {
    saveStorage(REFRESH_TOKEN_KEY, tokens.refresh);
    saveStorage(USER_KEY, user);

    set({
      user,
      accessToken: tokens.access,
      refreshToken: tokens.refresh,
      isAuthenticated: true,
      isInitialized: true,
    });
  },

  // Update access token after refresh
  setAccessToken: (accessToken) => {
    set({ accessToken });
  },

  // Mark authentication bootstrap as completed
  setInitialized: (value = true) => {
    set({ isInitialized: value });
  },

  // Clear session
  clearAuth: () => {
    removeStorage(REFRESH_TOKEN_KEY);
    removeStorage(USER_KEY);

    set({
      user: null,
      accessToken: null,
      refreshToken: null,
      isAuthenticated: false,
    });
  },


// Update tokens after successful refresh
setTokens: ({ access, refresh }) => {
  if (refresh) {
    saveStorage(REFRESH_TOKEN_KEY, refresh);
  }

  set({
    accessToken: access,
    refreshToken: refresh,
    isAuthenticated: true,
  });
},

}));


