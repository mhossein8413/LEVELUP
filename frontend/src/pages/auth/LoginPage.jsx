
import { useLogin } from "../../features/auth/hooks/useLogin";
import { Link, useNavigate, useLocation } from "react-router-dom";

import AuthLayout from "../../layouts/AuthLayout";

import LoginForm from "../../features/auth/components/LoginForm";
import LoginSidebar from "../../features/auth/components/LoginSidebar";

import Alert from "../../components/ui/Alert";



function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const loginMutation = useLogin();

  const handleLogin = async (credentials) => {
  try {
    await loginMutation.mutateAsync(credentials);

    const destination =
      location.state?.from?.pathname || "/dashboard";

    navigate(destination, { replace: true });

  } catch {
    // Error is displayed through mutation.error
  }
};

  const serverError =
    loginMutation.error?.response?.data?.message ||
    loginMutation.error?.message ||
    "";

  return (
    <AuthLayout
      sidebar={<LoginSidebar />}
      footer={
        <p className="text-sm text-on-surface-variant">
          هنوز حساب کاربری نداری؟

          <Link
            to="/register"
            className="mr-1 font-bold text-primary hover:underline"
          >
            همین حالا رایگان ثبت‌نام کن
          </Link>
        </p>
      }
    >

      <header className="mb-8 flex items-center justify-between">

        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-white shadow-lg shadow-primary/20">
            <span className="material-symbols-outlined text-3xl">
              bolt
            </span>
          </div>

          <div>
            <span className="block text-2xl font-bold text-primary">
              لِول‌آپ
            </span>

            <span className="block text-xs text-outline">
              LEVEL UP
            </span>
          </div>
        </div>

        <span className="hidden items-center gap-2 rounded-full bg-secondary-fixed/30 px-3 py-2 text-sm text-secondary sm:flex">
          <span className="h-2 w-2 rounded-full bg-secondary" />
          سیستم امن و فعال
        </span>

      </header>

      <div className="mb-8 space-y-3">

        <span className="inline-flex items-center gap-1 rounded-full bg-primary-fixed/50 px-3 py-1 text-sm text-primary">
          <span className="material-symbols-outlined text-base">
            verified
          </span>
          ورود ایمن به حساب کاربری
        </span>

        <h1 className="text-2xl font-bold text-on-surface md:text-3xl">
          خوش برگشتی قهرمان!
        </h1>

        <p className="text-sm leading-7 text-on-surface-variant">
          آماده‌ای یک پله دیگر به اهدافت نزدیک‌تر شوی؟
          استمرار تو شاه‌کلید موفقیت امروز است.
        </p>

      </div>

      <Alert type="success">
        {loginMutation.isSuccess
          ? "ورود شما با موفقیت انجام شد."
          : null}
      </Alert>

      <LoginForm
        onSubmit={handleLogin}
        loading={loginMutation.isPending}
        error={serverError}
      />

    </AuthLayout>
  );
}

export default LoginPage;
