
import { useState } from "react";

function PasswordInput({ value, onChange }) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="space-y-2">
      <label
        htmlFor="login-password"
        className="block text-sm font-semibold text-on-surface"
      >
        رمز عبور
      </label>

      <div className="relative flex items-center">
        <span className="material-symbols-outlined absolute right-3.5 text-outline">
          lock
        </span>

        <input
          id="login-password"
          type={visible ? "text" : "password"}
          value={value}
          onChange={onChange}
          autoComplete="current-password"
          placeholder="••••••••"
          required
          className="w-full rounded-lg bg-surface-low py-3 pr-12 pl-12 text-sm outline-none transition-all focus:bg-white focus:ring-2 focus:ring-primary/20"
        />

        <button
          type="button"
          onClick={() => setVisible(!visible)}
          aria-label={visible ? "مخفی کردن رمز" : "نمایش رمز"}
          className="absolute left-3.5 text-outline hover:text-on-surface"
        >
          <span className="material-symbols-outlined">
            {visible ? "visibility_off" : "visibility"}
          </span>
        </button>
      </div>
    </div>
  );
}

export default PasswordInput;
