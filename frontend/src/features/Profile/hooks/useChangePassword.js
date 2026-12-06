import { useMutation } from "@tanstack/react-query";
import passwordService from "../../../services/passwordService";

export default function useChangePassword() {
  return useMutation({
    mutationFn: async (passwordData) => {
      const {
        current_password,
        new_password,
        confirm_password,
      } = passwordData;

      if (!current_password || !new_password || !confirm_password) {
        throw new Error("لطفاً تمام فیلدها را تکمیل کن.");
      }

      if (new_password !== confirm_password) {
        throw new Error("رمز عبور جدید با تکرار آن مطابقت ندارد.");
      }

      if (current_password === new_password) {
        throw new Error(
          "رمز عبور جدید نباید با رمز عبور فعلی یکسان باشد."
        );
      }

      const response =
        await passwordService.changePassword(passwordData);

      if (!response?.success) {
        throw new Error(
          response?.message || "تغییر رمز عبور ناموفق بود."
        );
      }

      return response;
    },
  });
}