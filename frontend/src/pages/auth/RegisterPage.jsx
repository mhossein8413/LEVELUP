import { Link, useNavigate } from "react-router-dom";

import { useRegister } from "../../features/auth/hooks/useRegister";

import AuthLayout from "../../layouts/AuthLayout";

import RegisterForm from "../../features/auth/components/RegisterForm";
import RegisterSidebar from "../../features/auth/components/RegisterSidebar";

function RegisterPage() {
  const navigate = useNavigate();
  const registerMutation = useRegister();

  const handleRegister = async (formData) => {
    const {
      confirm_password,
      ...userData
    } = formData;

    try {
      await registerMutation.mutateAsync(userData);

      navigate("/dashboard", {
        replace: true,
      });

    } catch {
      // API errors are shown inside RegisterForm.
    }
  };

  const responseData =
    registerMutation.error?.response?.data;

  const serverMessage =
    responseData?.message ||
    registerMutation.error?.message ||
    "";

  const fieldErrors = responseData?.errors || {};

  return (
    <AuthLayout
      sidebar={<RegisterSidebar />}
      footer={
        <p className="text-sm text-on-surface-variant">
          قبلاً در لِول‌آپ عضو شدی؟

          <Link
            to="/login"
            className="mr-1 font-bold text-primary hover:underline"
          >
            وارد شو
          </Link>
        </p>
      }
    >

      <header className="mb-8 flex items-center gap-3">

        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-white shadow-md">
          <span className="material-symbols-outlined text-3xl">
            bolt
          </span>
        </div>

        <div>
          <span className="block text-2xl font-bold text-primary">
            لِـوِل‌آپ | LEVEL UP
          </span>

          <span className="block text-xs text-outline">
            پلتفرم گیمفیکیشن رشد فردی و رقابت دوستانه
          </span>
        </div>

      </header>

      <div className="mb-8 space-y-3">

        <h1 className="text-2xl font-bold leading-relaxed text-on-surface md:text-3xl">
          آغاز ماجراجویی رشد فردی
        </h1>

        <p className="text-sm leading-7 text-on-surface-variant">
          عادت‌های پایدار بساز، امتیاز تجربه جمع کن و در کنار
          افراد باانگیزه هر روز یک پله ارتقا پیدا کن.
        </p>

      </div>

      <div className="mb-6 flex items-center gap-2 rounded-lg bg-secondary-fixed/30 p-3 text-sm text-secondary">
        <span className="material-symbols-outlined">
          verified_user
        </span>

        اطلاعات شما با امنیت پردازش می‌شود.
      </div>

      <RegisterForm
        onSubmit={handleRegister}
        loading={registerMutation.isPending}
        error={serverMessage}
        fieldErrors={fieldErrors}
      />

    </AuthLayout>
  );
}

export default RegisterPage;
