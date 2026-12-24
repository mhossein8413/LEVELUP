import { useEffect } from "react";
import communityService from "../../../services/communityService";

/**
 * Keep the user's community presence fresh while the authenticated app shell
 * is mounted. The backend considers a user online for two minutes after the
 * most recent heartbeat, so a one-minute interval leaves a safe margin.
 */
export default function usePresenceHeartbeat() {
  useEffect(() => {
    const sendHeartbeat = () => {
      if (document.visibilityState !== "visible") return;

      communityService.updatePresence().catch(() => {
        // Presence is best-effort and must never block the application shell.
      });
    };

    sendHeartbeat();

    const intervalId = window.setInterval(sendHeartbeat, 60_000);
    document.addEventListener("visibilitychange", sendHeartbeat);
    window.addEventListener("focus", sendHeartbeat);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", sendHeartbeat);
      window.removeEventListener("focus", sendHeartbeat);
    };
  }, []);
}
