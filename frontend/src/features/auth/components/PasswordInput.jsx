
import { useState } from "react";

function PasswordInput({
  id = "login-password",
  label = "رمز عبور",
  value,
  onChange,
  autoComplete = "current-password",
  error,
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="space-y-2">
      <label
        htmlFor={id}
        className="block text-sm font-semibold text-on-surface"
      >
        {label}
      </label>

      <div className="relative flex items-center">
        <span className="material-symbols-outlined absolute right-3.5 text-outline">
          lock
        </span>

        <input
          id={id}
          type={visible ? "text" : "password"}
          dir="ltr"
          value={value}
          onChange={onChange}
          autoComplete={autoComplete}
          required
          minLength={8}
          className={`w-full rounded-lg bg-surface-low py-3 pl-12 pr-12 text-sm outline-none transition-all focus:bg-white focus:ring-2 focus:ring-primary/20 ${
            error ? "ring-2 ring-red-300" : ""
          }`}
        />

        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? "مخفی کردن رمز" : "نمایش رمز"}
          className="absolute left-3.5 text-outline hover:text-on-surface"
        >
          <span className="material-symbols-outlined">
            {visible ? "visibility_off" : "visibility"}
          </span>
        </button>
      </div>

      {error && (
        <p className="text-xs text-red-600">
          {Array.isArray(error) ? error[0] : error}
        </p>
      )}
    </div>
  );
}

export default PasswordInput;
