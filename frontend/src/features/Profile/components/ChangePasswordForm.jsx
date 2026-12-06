import { useState } from "react";
import useChangePassword from "../hooks/useChangePassword";

const initialForm = {
  current_password: "",
  new_password: "",
  confirm_password: "",
};

function getErrorMessage(error) {
  const data = error?.response?.data;

  if (data?.message) return data.message;
  if (data?.detail) return data.detail;

  if (data?.errors) {
    const firstError = Object.values(data.errors).flat()[0];
    if (firstError) return firstError;
  }

  return error?.message || "تغییر رمز عبور انجام نشد. دوباره تلاش کن.";
}

function PasswordField({ label, name, value, onChange, autoComplete }) {
  return (
    <div className="min-w-0">
      <label
        htmlFor={name}
        className="mb-2 block text-sm font-medium text-slate-700"
      >
        {label}
      </label>

      <input
        id={name}
        name={name}
        type="password"
        value={value}
        onChange={onChange}
        autoComplete={autoComplete}
        required
        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-indigo-400 focus:bg-white focus:ring-4 focus:ring-indigo-50"
        placeholder="رمز عبور را وارد کن"
      />
    </div>
  );
}

export default function ChangePasswordForm() {
  const [form, setForm] = useState(initialForm);
  const [successMessage, setSuccessMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  const { mutateAsync, isPending } = useChangePassword();

  const handleChange = (event) => {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));

    setSuccessMessage("");
    setErrorMessage("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    setSuccessMessage("");
    setErrorMessage("");

    if (form.new_password !== form.confirm_password) {
      setErrorMessage("رمز عبور جدید با تکرار آن مطابقت ندارد.");
      return;
    }

    if (form.current_password === form.new_password) {
      setErrorMessage("رمز عبور جدید باید با رمز فعلی متفاوت باشد.");
      return;
    }

    try {
      await mutateAsync(form);

      setForm(initialForm);
      setSuccessMessage("رمز عبور با موفقیت تغییر کرد.");
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    }
  };

  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="mb-6 flex items-start gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            className="h-5 w-5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
          >
            <rect x="4" y="10" width="16" height="11" rx="2" />
            <path d="M8 10V7a4 4 0 0 1 8 0v3" />
            <path d="M12 14v3" />
          </svg>
        </div>

        <div>
          <h3 className="font-bold text-slate-800">
            تغییر رمز عبور
          </h3>
          <p className="mt-1 text-sm leading-6 text-slate-500">
            برای حفظ امنیت حساب کاربری، رمز عبور فعلی و رمز جدید را وارد کن.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <PasswordField
          label="رمز عبور فعلی"
          name="current_password"
          value={form.current_password}
          onChange={handleChange}
          autoComplete="current-password"
        />

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <PasswordField
            label="رمز عبور جدید"
            name="new_password"
            value={form.new_password}
            onChange={handleChange}
            autoComplete="new-password"
          />

          <PasswordField
            label="تکرار رمز عبور جدید"
            name="confirm_password"
            value={form.confirm_password}
            onChange={handleChange}
            autoComplete="new-password"
          />
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            {errorMessage}
          </div>
        )}

        {successMessage && (
          <div
            role="status"
            className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700"
          >
            {successMessage}
          </div>
        )}

        <div className="flex justify-end border-t border-slate-100 pt-5">
          <button
            type="submit"
            disabled={isPending}
            className="rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isPending ? "در حال تغییر رمز..." : "تغییر رمز عبور"}
          </button>
        </div>
      </form>
    </section>
  );
}