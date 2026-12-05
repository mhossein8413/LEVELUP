
import { useState } from "react";

import Button from "../../../components/ui/Button";
import Alert from "../../../components/ui/Alert";
import FormField from "../../../components/ui/FormField";
import PasswordInput from "./PasswordInput";

function LoginForm({ onSubmit, loading, error }) {
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);

  const handleSubmit = (event) => {
    event.preventDefault();

    onSubmit({
      identifier: identifier.trim(),
      password,
      rememberMe,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">

      <FormField
        id="login-identifier"
        label="نام کاربری یا ایمیل"
        icon="alternate_email"
        value={identifier}
        onChange={(e) => setIdentifier(e.target.value)}
        placeholder="نام کاربری یا name@example.com"
        autoComplete="username"
        required
      />

      <PasswordInput
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />

      <div className="flex items-center justify-between pt-1">
        <label className="flex cursor-pointer items-center gap-2 text-sm text-on-surface-variant">
          <input
            type="checkbox"
            checked={rememberMe}
            onChange={(e) => setRememberMe(e.target.checked)}
            className="h-4 w-4 accent-primary"
          />

          مرا به خاطر بسپار
        </label>

        <button
          type="button"
          disabled
          className="text-xs text-outline"
          title="بازیابی رمز عبور در مرحله بعد پیاده‌سازی می‌شود"
        >
          فراموشی رمز عبور
        </button>
      </div>

      <Alert type="error">{error}</Alert>

      <Button
        type="submit"
        loading={loading}
        className="mt-5 w-full py-3.5"
      >
        {loading ? "در حال ورود..." : "ورود به لِول‌آپ"}

        {!loading && (
          <span className="material-symbols-outlined">
            arrow_back
          </span>
        )}
      </Button>

      <div className="relative flex items-center justify-center py-3">
        <div className="h-px w-full bg-surface-highest" />
        <span className="absolute bg-white px-4 text-xs text-outline">
          یا ورود سریع با
        </span>
      </div>

      <Button
        type="button"
        variant="outline"
        disabled
        className="w-full"
        title="ورود گوگل هنوز پیاده‌سازی نشده است"
      >
        ورود با حساب کاربری گوگل
      </Button>

    </form>
  );
}

export default LoginForm;
