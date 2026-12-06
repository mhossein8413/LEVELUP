
import { useState } from "react";

import Button from "../../../components/ui/Button";
import Alert from "../../../components/ui/Alert";
import FormField from "../../../components/ui/FormField";

import PasswordInput from "./PasswordInput";
import TermsModal from "./TermsModal";

import { useUsernameAvailability } from "../hooks/useUsernameAvailability";

const initialForm = {
  first_name: "",
  last_name: "",
  username: "",
  email: "",
  phone_number: "",
  password: "",
  confirm_password: "",
};

function RegisterForm({
  onSubmit,
  loading,
  error,
  fieldErrors = {},
}) {
  const [form, setForm] = useState(initialForm);

  // Terms states
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [termsRead, setTermsRead] = useState(false);
  const [termsModalOpen, setTermsModalOpen] = useState(false);

  // Client validation error
  const [clientError, setClientError] = useState("");

  // Username availability
  const usernameCheck = useUsernameAvailability(form.username);

  const usernameValid = usernameCheck.isFormatValid;
  const usernameAvailable = usernameCheck.isAvailable;

  // Update form fields
  const updateField = (name, value) => {
    setForm((prev) => ({
      ...prev,
      [name]: value,
    }));

    setClientError("");
  };

  // Password strength
  const strengthChecks = [
    form.password.length >= 8,
    /[a-z]/.test(form.password),
    /[A-Z]/.test(form.password),
    /\d/.test(form.password),
    /[^A-Za-z0-9]/.test(form.password),
  ];

  const strength = strengthChecks.filter(Boolean).length;

  const strengthLabels = [
    "رمز عبور وارد نشده",
    "ضعیف",
    "متوسط",
    "خوب",
    "قوی",
    "بسیار قوی",
  ];

  // Server field errors
  const fieldError = (name) => fieldErrors?.[name];

  // Submit registration
  const handleSubmit = (event) => {
    event.preventDefault();

    setClientError("");

    // Username format
    if (!usernameValid) {
      setClientError(
        "نام کاربری باید ۳ تا ۵۰ کاراکتر و شامل حروف لاتین، عدد، نقطه، خط تیره یا زیرخط باشد."
      );
      return;
    }

    // Username availability
    if (usernameCheck.isChecking) {
      setClientError(
        "لطفاً تا تکمیل بررسی نام کاربری صبر کنید."
      );
      return;
    }

    if (usernameCheck.isError) {
      setClientError(
        "بررسی نام کاربری انجام نشد. لطفاً دوباره تلاش کنید."
      );
      return;
    }

    if (usernameCheck.isTaken) {
      setClientError(
        "این نام کاربری قبلاً ثبت شده است. نام دیگری انتخاب کنید."
      );
      return;
    }

    if (!usernameAvailable) {
      setClientError(
        "ابتدا باید آزاد بودن نام کاربری تأیید شود."
      );
      return;
    }

    // Password validation
    if (form.password.length < 8) {
      setClientError(
        "رمز عبور باید حداقل ۸ کاراکتر باشد."
      );
      return;
    }

    if (form.password !== form.confirm_password) {
      setClientError(
        "رمز عبور و تکرار آن یکسان نیستند."
      );
      return;
    }

    // Terms validation
    if (!termsRead || !termsAccepted) {
      setClientError(
        "ابتدا قوانین را مطالعه و تأیید کنید."
      );
      return;
    }

    // Submit valid form
    onSubmit({
      ...form,
      username: form.username.trim(),
      email: form.email.trim(),
      phone_number: form.phone_number.trim(),
    });
  };

  return (
    <>
      <form
        onSubmit={handleSubmit}
        className="flex flex-col gap-5"
      >

        {/* First name and last name */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">

          <FormField
            id="first_name"
            label="نام"
            icon="person"
            value={form.first_name}
            onChange={(e) =>
              updateField("first_name", e.target.value)
            }
            placeholder="نام شما"
            autoComplete="given-name"
            maxLength={150}
            error={fieldError("first_name")}
          />

          <FormField
            id="last_name"
            label="نام خانوادگی"
            icon="person"
            value={form.last_name}
            onChange={(e) =>
              updateField("last_name", e.target.value)
            }
            placeholder="نام خانوادگی شما"
            autoComplete="family-name"
            maxLength={150}
            error={fieldError("last_name")}
          />

        </div>

        {/* Username */}
        <div className="space-y-2">

          <FormField
            id="username"
            label="نام کاربری (لاتین)"
            icon="alternate_email"
            value={form.username}
            onChange={(e) =>
              updateField(
                "username",
                e.target.value.replace(/\s/g, "").slice(0, 50)
              )
            }
            placeholder="مثلاً parsa_growth"
            autoComplete="username"
            dir="ltr"
            minLength={3}
            maxLength={50}
            pattern="[A-Za-z0-9_.-]+"
            required
            error={fieldError("username")}
          />

          {/* Username availability status */}
          {form.username.length > 0 && (
            <div className="flex items-center gap-1.5 text-xs">

              {!usernameValid && (
                <>
                  <span className="material-symbols-outlined text-base text-red-600">
                    error
                  </span>

                  <span className="text-red-600">
                    نام کاربری باید ۳ تا ۵۰ کاراکتر و شامل حروف لاتین، عدد، نقطه، خط تیره یا زیرخط باشد.
                  </span>
                </>
              )}

              {usernameValid && usernameCheck.isChecking && (
                <>
                  <span className="material-symbols-outlined animate-spin text-base text-primary">
                    progress_activity
                  </span>

                  <span className="text-primary">
                    در حال بررسی نام کاربری...
                  </span>
                </>
              )}

              {usernameValid && usernameAvailable && (
                <>
                  <span className="material-symbols-outlined text-base text-secondary">
                    check_circle
                  </span>

                  <span className="text-secondary">
                    این نام کاربری در دسترس است.
                  </span>
                </>
              )}

              {usernameValid && usernameCheck.isTaken && (
                <>
                  <span className="material-symbols-outlined text-base text-red-600">
                    cancel
                  </span>

                  <span className="text-red-600">
                    این نام کاربری قبلاً ثبت شده است.
                  </span>
                </>
              )}

              {usernameValid && usernameCheck.isError && (
                <>
                  <span className="material-symbols-outlined text-base text-amber-600">
                    warning
                  </span>

                  <span className="text-amber-600">
                    بررسی نام کاربری ناموفق بود.
                  </span>

                  <button
                    type="button"
                    onClick={() => usernameCheck.refetch()}
                    className="font-semibold text-amber-700 underline"
                  >
                    تلاش مجدد
                  </button>
                </>
              )}

            </div>
          )}

        </div>

        {/* Email */}
        <FormField
          id="email"
          label="آدرس ایمیل"
          icon="mail"
          type="email"
          value={form.email}
          onChange={(e) =>
            updateField("email", e.target.value)
          }
          placeholder="name@example.com"
          autoComplete="email"
          dir="ltr"
          maxLength={254}
          required
          error={fieldError("email")}
        />

        {/* Phone number */}
        <FormField
          id="phone_number"
          label="شماره موبایل"
          icon="phone_iphone"
          type="tel"
          value={form.phone_number}
          onChange={(e) =>
            updateField(
              "phone_number",
              e.target.value.replace(/\D/g, "").slice(0, 11)
            )
          }
          placeholder="09123456789"
          autoComplete="tel"
          dir="ltr"
          inputMode="numeric"
          maxLength={11}
          pattern="09[0-9]{9}"
          required
          error={fieldError("phone_number")}
        />

        {/* Password */}
        <PasswordInput
          id="register-password"
          label="رمز عبور ایمن"
          value={form.password}
          onChange={(e) =>
            updateField("password", e.target.value)
          }
          autoComplete="new-password"
          error={fieldError("password")}
        />

        {/* Password strength */}
        <div className="space-y-2">

          <div className="flex justify-between text-xs">
            <span className="text-on-surface-variant">
              امنیت رمز عبور
            </span>

            <span className="font-semibold text-primary">
              {strengthLabels[strength]}
            </span>
          </div>

          <div className="grid grid-cols-5 gap-1.5">
            {strengthChecks.map((valid, index) => (
              <div
                key={index}
                className={`h-1.5 rounded-full transition-colors ${
                  valid
                    ? strength >= 4
                      ? "bg-secondary"
                      : "bg-amber-500"
                    : "bg-surface-highest"
                }`}
              />
            ))}
          </div>

          <p className="text-xs text-outline">
            حداقل ۸ کاراکتر؛ ترکیبی از حروف، عدد و نماد پیشنهاد می‌شود.
          </p>

        </div>

        {/* Confirm password */}
        <PasswordInput
          id="register-confirm-password"
          label="تکرار رمز عبور"
          value={form.confirm_password}
          onChange={(e) =>
            updateField("confirm_password", e.target.value)
          }
          autoComplete="new-password"
        />

        {/* Terms acceptance */}
        <div className="space-y-2">

          <div className="flex items-start gap-2 text-sm leading-7">

            <input
              id="termsAccepted"
              type="checkbox"
              checked={termsAccepted}
              disabled={!termsRead}
              onChange={(e) =>
                setTermsAccepted(e.target.checked)
              }
              aria-label="پذیرش قوانین و مقررات"
              className="mt-2 h-4 w-4 shrink-0 accent-secondary disabled:cursor-not-allowed"
            />

            <p
              className={
                !termsRead
                  ? "text-outline"
                  : "text-on-surface-variant"
              }
            >
              با{" "}
              <button
                type="button"
                onClick={() =>
                  setTermsModalOpen(true)
                }
                className="font-semibold text-primary underline underline-offset-4 hover:text-primary-container"
              >
                قوانین و مقررات LEVEL UP
              </button>{" "}
              و منشور رقابت سالم موافقم.
            </p>

          </div>

          {!termsRead && (
            <p className="mr-6 text-xs text-outline">
              ابتدا قوانین را مطالعه کنید تا امکان پذیرش فعال شود.
            </p>
          )}

        </div>

        {/* Client and server errors */}
        <Alert type="error">
          {clientError || error}
        </Alert>

        {/* Submit */}
        <Button
          type="submit"
          loading={loading}
          disabled={
            loading ||
            !termsRead ||
            !termsAccepted ||
            !usernameValid ||
            !usernameAvailable ||
            usernameCheck.isChecking ||
            usernameCheck.isError
          }
          className="w-full rounded-xl bg-gradient-to-l from-primary via-primary-container to-tertiary py-4"
        >
          <span className="material-symbols-outlined">
            stars
          </span>

          ایجاد حساب کاربری

          <span className="material-symbols-outlined">
            arrow_back
          </span>
        </Button>

        {/* Security message */}
        <div className="flex items-center justify-center gap-2 text-xs text-secondary">
          <span className="material-symbols-outlined text-base">
            lock
          </span>

          اطلاعات شما با امنیت ذخیره می‌شود.
        </div>

      </form>

      {/* Terms Modal */}
      <TermsModal
        open={termsModalOpen}
        onClose={() => setTermsModalOpen(false)}
        onRead={() => {
          setTermsRead(true);
          setTermsModalOpen(false);
        }}
      />

    </>
  );
}

export default RegisterForm;