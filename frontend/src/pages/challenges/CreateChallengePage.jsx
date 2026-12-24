
import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import DatePickerModule from "react-multi-date-picker";
import TimePickerModule from "react-multi-date-picker/plugins/time_picker";

import persian from "react-date-object/calendars/persian";
import persian_fa from "react-date-object/locales/persian_fa";

import { useActivityTypes } from "../../features/goals/hooks/useGoalsData";
import challengeService from "../../services/challengeService";


/* =========================================
   FIX: Resolve actual React components
========================================= */

const PersianDatePicker =
  DatePickerModule?.default ?? DatePickerModule;

const PersianTimePicker =
  TimePickerModule?.default ?? TimePickerModule;


/* =========================================
   Constants
========================================= */

const DIFFICULTIES = [
  {
    value: "easy",
    label: "آسان",
    description: "مناسب شروع و ایجاد عادت",
  },
  {
    value: "medium",
    label: "متوسط",
    description: "نیازمند استمرار و برنامه‌ریزی",
  },
  {
    value: "advanced",
    label: "پیشرفته",
    description: "نیازمند تلاش منظم",
  },
  {
    value: "challenging",
    label: "چالش‌برانگیز",
    description: "برای اهداف دشوارتر",
  },
];

const VISIBILITIES = [
  {
    value: "public",
    label: "عمومی",
    icon: "public",
    description: "همه کاربران می‌توانند چالش را پیدا کنند.",
  },
  {
    value: "private",
    label: "خصوصی",
    icon: "lock",
    description: "چالش در فهرست عمومی نمایش داده نمی‌شود.",
  },
  {
    value: "invite_only",
    label: "فقط با دعوت",
    icon: "mail",
    description: "شرکت در چالش فقط با دعوت امکان‌پذیر است.",
  },
];


/* =========================================
   Helpers
========================================= */

function formatNumber(value) {
  return new Intl.NumberFormat("fa-IR").format(value ?? 0);
}


function formatDateTime(value) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
    dateStyle: "long",
    timeStyle: "short",
  }).format(date);
}


function toLocalDateTimeValue(date) {
  if (
    !(date instanceof Date) ||
    Number.isNaN(date.getTime())
  ) {
    return "";
  }

  const pad = (value) => String(value).padStart(2, "0");

  return (
    `${date.getFullYear()}-` +
    `${pad(date.getMonth() + 1)}-` +
    `${pad(date.getDate())}T` +
    `${pad(date.getHours())}:` +
    `${pad(date.getMinutes())}`
  );
}


function toIsoDateTime(value) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    throw new Error("یکی از تاریخ‌ها یا ساعت‌ها معتبر نیست.");
  }

  return date.toISOString();
}


function getDuration(start, end) {
  const startTime = new Date(start).getTime();
  const endTime = new Date(end).getTime();

  if (
    !Number.isFinite(startTime) ||
    !Number.isFinite(endTime)
  ) {
    return null;
  }

  return Math.ceil(
    (endTime - startTime) / (1000 * 60 * 60 * 24)
  );
}


function createInitialForm() {
  return {
    title: "",
    description: "",
    category_id: "",
    visibility: "public",
    competition_mode: "individual",
    difficulty_level: "medium",
    reward_xp: "0",
    start_at: "",
    end_at: "",
    join_deadline: "",
    max_participants: "",
  };
}


/* =========================================
   Persian Date Time Picker
========================================= */

function PersianDateTimePicker({
  label,
  value,
  onChange,
  hint,
  required = false,
}) {
  const pickerValue = value
    ? new Date(value)
    : null;

  return (
    <div className="min-w-0 space-y-2">

      <label className="block text-sm font-bold text-on-surface">

        {label}

        {required && (
          <span className="mr-1 text-error">*</span>
        )}

      </label>


      <div className="relative w-full">

        <div className="pointer-events-none absolute right-3 top-1/2 z-10 -translate-y-1/2">

          <span className="material-symbols-outlined text-xl text-primary">
            calendar_month
          </span>

        </div>


        <PersianDatePicker
          value={pickerValue}

          onChange={(dateObject) => {
            const selectedDate = dateObject
              ? dateObject.toDate()
              : null;

            onChange(
              selectedDate
                ? toLocalDateTimeValue(selectedDate)
                : ""
            );
          }}

          calendar={persian}
          locale={persian_fa}
          format="YYYY/MM/DD HH:mm"
          calendarPosition="bottom-right"

          plugins={[
            <PersianTimePicker
              key="persian-time-picker"
              position="bottom"
              hideSeconds
              hStep={1}
              mStep={5}
            />,
          ]}

          inputClass="
            w-full
            rounded-xl
            border
            border-outline-variant/70
            bg-surface-container-lowest
            py-3
            pl-4
            pr-11
            text-sm
            text-on-surface
            outline-none
            transition
            focus:border-primary
            focus:ring-2
            focus:ring-primary/10
          "

          containerClassName="w-full"
          placeholder="انتخاب تاریخ شمسی و ساعت"
          editable={false}
          portal
          zIndex={1200}
          shadow
        />

      </div>


      {hint && (
        <p className="text-[11px] leading-5 text-on-surface-variant">
          {hint}
        </p>
      )}

    </div>
  );
}


/* =========================================
   Reusable Fields
========================================= */

function Field({
  label,
  hint,
  required,
  children,
}) {
  return (
    <div className="min-w-0 space-y-2">

      <label className="block text-sm font-bold text-on-surface">

        {label}

        {required && (
          <span className="mr-1 text-error">*</span>
        )}

      </label>

      {children}

      {hint && (
        <p className="text-[11px] leading-5 text-on-surface-variant">
          {hint}
        </p>
      )}

    </div>
  );
}


function TextInput({
  name,
  value,
  onChange,
  ...props
}) {
  return (
    <input
      name={name}
      value={value}
      onChange={onChange}
      className="w-full rounded-xl border border-outline-variant/70 bg-surface-container-lowest px-4 py-3 text-sm text-on-surface outline-none transition placeholder:text-outline focus:border-primary focus:ring-2 focus:ring-primary/10"
      {...props}
    />
  );
}


function SectionTitle({
  icon,
  title,
  description,
}) {
  return (
    <div className="flex items-start gap-3">

      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-fixed text-primary">

        <span className="material-symbols-outlined text-xl">
          {icon}
        </span>

      </div>

      <div>

        <h2 className="font-bold text-on-surface">
          {title}
        </h2>

        {description && (
          <p className="mt-1 text-xs leading-6 text-on-surface-variant">
            {description}
          </p>
        )}

      </div>

    </div>
  );
}


/* =========================================
   Challenge Preview
========================================= */

function ChallengePreview({
  form,
  category,
  onBack,
  onSubmit,
  isSubmitting = false,
  submitError = "",
}) {
  const difficulty = DIFFICULTIES.find(
    (item) => item.value === form.difficulty_level
  );

  const visibility = VISIBILITIES.find(
    (item) => item.value === form.visibility
  );

  const duration = getDuration(
    form.start_at,
    form.end_at
  );

  const previewRows = [
    {
      label: "دسته‌بندی",
      value: category?.name,
    },
    {
      label: "نوع رقابت",
      value: "فردی",
    },
    {
      label: "سطح دشواری",
      value: difficulty?.label,
    },
    {
      label: "دسترسی",
      value: visibility?.label,
    },
    {
      label: "تاریخ شروع",
      value: formatDateTime(form.start_at),
    },
    {
      label: "تاریخ پایان",
      value: formatDateTime(form.end_at),
    },
    {
      label: "مهلت عضویت",
      value: formatDateTime(form.join_deadline),
    },
    {
      label: "مدت چالش",
      value:
        duration !== null
          ? `${formatNumber(duration)} روز`
          : "—",
    },
    {
      label: "پاداش",
      value: `${formatNumber(Number(form.reward_xp))} XP`,
    },
    {
      label: "ظرفیت",
      value: form.max_participants
        ? `${formatNumber(Number(form.max_participants))} نفر`
        : "نامحدود",
    },
  ];


  return (
    <div className="space-y-6">

      <div className="rounded-2xl bg-gradient-to-l from-primary to-primary-container p-6 text-white shadow-lg shadow-primary/10">

        <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold">

          <span className="material-symbols-outlined text-base">
            visibility
          </span>

          پیش‌نمایش چالش

        </div>

        <h2 className="mt-5 text-2xl font-extrabold leading-9">
          {form.title}
        </h2>

        {form.description && (
          <p className="mt-3 text-sm leading-7 text-white/80">
            {form.description}
          </p>
        )}

        <div className="mt-5 flex flex-wrap gap-2">

          <span className="rounded-lg bg-white/15 px-3 py-1.5 text-xs font-semibold">
            {category?.name}
          </span>

          <span className="rounded-lg bg-white/15 px-3 py-1.5 text-xs font-semibold">
            {difficulty?.label}
          </span>

          <span className="rounded-lg bg-white/15 px-3 py-1.5 text-xs font-semibold">
            {visibility?.label}
          </span>

        </div>

      </div>


      <section className="rounded-2xl border border-outline-variant/40 bg-white p-5">

        <h3 className="font-bold text-on-surface">
          اطلاعات نهایی چالش
        </h3>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">

          {previewRows.map((row) => (
            <div
              key={row.label}
              className="rounded-xl bg-surface-container-low p-3"
            >

              <p className="text-xs text-on-surface-variant">
                {row.label}
              </p>

              <p className="mt-1 text-sm font-bold text-on-surface">
                {row.value || "—"}
              </p>

            </div>
          ))}

        </div>

      </section>


      <div className="flex items-start gap-3 rounded-xl border border-primary/15 bg-primary-fixed/40 p-4">

        <span className="material-symbols-outlined text-xl text-primary">
          info
        </span>

        <p className="text-xs leading-6 text-on-surface-variant">
          اطلاعات چالش را بررسی کن. پس از ثبت نهایی، چالش در فهرست چالش‌های تو قرار می‌گیرد.
        </p>

      </div>


      {submitError && (
        <div
          role="alert"
          className="rounded-xl border border-error/20 bg-error-container/40 px-4 py-3 text-sm leading-6 text-on-error-container"
        >
          {submitError}
        </div>
      )}


      <div className="flex flex-col-reverse gap-3 sm:flex-row">

        <button
          type="button"
          onClick={onBack}
          className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-outline-variant px-5 py-3 text-sm font-semibold text-on-surface-variant transition hover:bg-surface-container-low"
        >

          <span className="material-symbols-outlined text-lg">
            edit
          </span>

          ویرایش اطلاعات

        </button>


        <button
          type="button"
          onClick={onSubmit}
          disabled={isSubmitting}
          className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-bold text-white transition hover:bg-primary-container disabled:cursor-not-allowed disabled:opacity-60"
        >

          <span className="material-symbols-outlined text-lg">
            {isSubmitting ? "hourglass_top" : "add_circle"}
          </span>

          {isSubmitting ? "در حال ثبت چالش..." : "ثبت نهایی چالش"}

        </button>

      </div>

    </div>
  );
}


/* =========================================
   Main Create Page
========================================= */

export default function CreateChallengePage() {
  const activityTypesQuery = useActivityTypes();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [form, setForm] = useState(createInitialForm);

  const [formError, setFormError] = useState("");

  const [showPreview, setShowPreview] = useState(false);


  const createMutation = useMutation({
    mutationFn: (payload) => challengeService.create(payload),
    onSuccess: async (response) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["challenges", "mine"] }),
        queryClient.invalidateQueries({ queryKey: ["challenges", "explore"] }),
      ]);

      const challengeId = response?.challenge?.id;

      if (challengeId) {
        navigate(`/challenges/${challengeId}`, {
          state: {
            challenge: response.challenge,
            from: "/challenges",
          },
          replace: true,
        });
        return;
      }

      navigate("/challenges", { replace: true });
    },
  });


  /* Categories */

  const categories = useMemo(() => {
    const categoryMap = new Map();

    for (const activityType of activityTypesQuery.data || []) {
      const category = activityType.category;

      if (category?.id && category?.name) {
        categoryMap.set(category.id, category);
      }
    }

    return [...categoryMap.values()];
  }, [activityTypesQuery.data]);


  const selectedCategory = categories.find(
    (category) => category.id === form.category_id
  );


  /* Handle fields */

  const handleChange = (event) => {
    const { name, value } = event.target;
    createMutation.reset();

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));

    setFormError("");
  };


  const handleDateChange = (name, value) => {
    createMutation.reset();

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));

    setFormError("");
  };


  /* =====================================
     Form validation
  ===================================== */

  const handlePreview = (event) => {
    event.preventDefault();

    setFormError("");


    if (!form.title.trim()) {
      setFormError("عنوان چالش را وارد کن.");
      return;
    }


    if (form.title.trim().length > 200) {
      setFormError(
        "عنوان چالش نباید بیشتر از ۲۰۰ کاراکتر باشد."
      );
      return;
    }


    if (!form.category_id || !selectedCategory) {
      setFormError("دسته‌بندی چالش را انتخاب کن.");
      return;
    }


    if (
      !form.start_at ||
      !form.end_at ||
      !form.join_deadline
    ) {
      setFormError(
        "تاریخ شروع، پایان و مهلت عضویت را مشخص کن."
      );
      return;
    }


    const start = new Date(form.start_at).getTime();

    const end = new Date(form.end_at).getTime();

    const joinDeadline = new Date(
      form.join_deadline
    ).getTime();


    if (
      !Number.isFinite(start) ||
      !Number.isFinite(end) ||
      !Number.isFinite(joinDeadline)
    ) {
      setFormError("یکی از تاریخ‌ها یا ساعت‌ها معتبر نیست.");
      return;
    }


    if (end <= start) {
      setFormError(
        "تاریخ پایان باید بعد از تاریخ شروع باشد."
      );
      return;
    }


    if (joinDeadline > start) {
      setFormError(
        "مهلت عضویت باید قبل از شروع یا هم‌زمان با آن باشد."
      );
      return;
    }


    const reward = Number(form.reward_xp);

    if (
      !Number.isInteger(reward) ||
      reward < 0
    ) {
      setFormError(
        "پاداش XP باید یک عدد صحیح و غیرمنفی باشد."
      );
      return;
    }


    if (form.max_participants.trim() !== "") {
      const capacity = Number(form.max_participants);

      if (
        !Number.isInteger(capacity) ||
        capacity <= 0
      ) {
        setFormError(
          "ظرفیت باید یک عدد صحیح بزرگ‌تر از صفر باشد یا خالی بماند."
        );
        return;
      }
    }


    setShowPreview(true);

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };


  const handleCreate = () => {
    try {
      createMutation.mutate({
        title: form.title.trim(),
        description: form.description.trim(),
        category_id: form.category_id,
        visibility: form.visibility,
        competition_mode: "individual",
        difficulty_level: form.difficulty_level,
        reward_xp: Number(form.reward_xp || 0),
        start_at: toIsoDateTime(form.start_at),
        end_at: toIsoDateTime(form.end_at),
        join_deadline: toIsoDateTime(form.join_deadline),
        max_participants:
          form.max_participants.trim() === ""
            ? null
            : Number(form.max_participants),
      });
    } catch (error) {
      setFormError(
        error?.message || "اطلاعات چالش معتبر نیست. دوباره بررسی کن."
      );
    }
  };


  /* =====================================
     Preview
  ===================================== */

  if (showPreview) {
    return (
      <div
        dir="rtl"
        className="mx-auto w-full max-w-4xl space-y-6"
      >

        <div className="flex items-center justify-between gap-3">

          <div>

            <p className="text-xs font-semibold text-secondary">
              مرحله دوم از دو مرحله
            </p>

            <h1 className="mt-1 text-2xl font-extrabold text-on-surface">
              بررسی و پیش‌نمایش چالش
            </h1>

          </div>


          <button
            type="button"
            onClick={() => setShowPreview(false)}
            className="rounded-xl p-2 text-on-surface-variant transition hover:bg-surface-container"
            aria-label="بازگشت به فرم"
          >

            <span className="material-symbols-outlined">
              arrow_forward
            </span>

          </button>

        </div>


        <ChallengePreview
          form={form}
          category={selectedCategory}
          onBack={() => setShowPreview(false)}
          onSubmit={handleCreate}
          isSubmitting={createMutation.isPending}
          submitError={
            createMutation.error?.response?.data?.message ||
            createMutation.error?.message ||
            ""
          }
        />

      </div>
    );
  }


  /* =====================================
     Form
  ===================================== */

  return (
    <div
      dir="rtl"
      className="mx-auto w-full max-w-5xl space-y-6"
    >

      {/* Header */}

      <section className="relative overflow-hidden rounded-2xl bg-white p-6 shadow-sm sm:p-8">

        <div className="pointer-events-none absolute -left-16 -top-20 h-56 w-56 rounded-full bg-primary/5 blur-3xl" />

        <div className="relative z-10">

          <Link
            to="/challenges"
            className="inline-flex items-center gap-1 text-xs font-semibold text-on-surface-variant transition hover:text-primary"
          >

            <span className="material-symbols-outlined text-base">
              arrow_forward
            </span>

            بازگشت به چالش‌های من

          </Link>


          <div className="mt-5 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">

            <div>

              <div className="inline-flex items-center gap-2 rounded-full bg-primary-fixed px-3 py-1.5 text-xs font-semibold text-on-primary-fixed">

                <span className="material-symbols-outlined text-base">
                  add_circle
                </span>

                ساخت تجربه‌ای تازه

              </div>

              <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-on-surface sm:text-3xl">
                ایجاد چالش جدید
              </h1>

              <p className="mt-2 max-w-2xl text-sm leading-7 text-on-surface-variant">
                یک هدف جذاب تعریف کن، زمان‌بندی آن را مشخص کن و دیگران را به رقابتی سالم و هدفمند دعوت کن.
              </p>

            </div>


            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-primary-fixed text-primary">

              <span className="material-symbols-outlined text-4xl">
                flag
              </span>

            </div>

          </div>


          {/* Step indicator */}

          <div className="mt-7 flex items-center gap-3">

            <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-container-high">

              <div className="h-full w-1/2 rounded-full bg-primary" />

            </div>

            <span className="shrink-0 text-xs font-semibold text-primary">
              مرحله ۱ از ۲
            </span>

          </div>

        </div>

      </section>


      <form
        onSubmit={handlePreview}
        className="space-y-5"
      >

        {/* Basic Information */}

        <section className="space-y-5 rounded-2xl border border-outline-variant/30 bg-white p-5 shadow-sm sm:p-6">

          <SectionTitle
            icon="edit_note"
            title="اطلاعات اصلی چالش"
            description="عنوان، توضیحات و دسته‌بندی مناسب را تعیین کن."
          />

          <div className="grid grid-cols-1 gap-5 pt-2">

            <Field
              label="عنوان چالش"
              required
              hint={`${formatNumber(form.title.length)} از ۲۰۰ کاراکتر`}
            >

              <TextInput
                name="title"
                value={form.title}
                onChange={handleChange}
                maxLength={200}
                placeholder="مثلاً چالش ۳۰ روز مطالعه روزانه"
                required
              />

            </Field>


            <Field
              label="توضیحات چالش"
              hint="هدف، روش انجام و انتظارات شرکت‌کنندگان را توضیح بده."
            >

              <textarea
                name="description"
                value={form.description}
                onChange={handleChange}
                rows={4}
                placeholder="در این چالش قرار است..."
                className="w-full resize-y rounded-xl border border-outline-variant/70 bg-surface-container-lowest px-4 py-3 text-sm leading-7 text-on-surface outline-none transition placeholder:text-outline focus:border-primary focus:ring-2 focus:ring-primary/10"
              />

            </Field>


            <Field
              label="دسته‌بندی چالش"
              required
              hint="دسته‌ها از سرویس واقعی انواع فعالیت دریافت می‌شوند."
            >

              <select
                name="category_id"
                value={form.category_id}
                onChange={handleChange}
                disabled={
                  activityTypesQuery.isLoading ||
                  activityTypesQuery.isError ||
                  categories.length === 0
                }
                required
                className="w-full rounded-xl border border-outline-variant/70 bg-surface-container-lowest px-4 py-3 text-sm text-on-surface outline-none transition focus:border-primary disabled:cursor-not-allowed disabled:opacity-60"
              >

                <option value="">
                  {activityTypesQuery.isLoading
                    ? "در حال دریافت دسته‌بندی‌ها..."
                    : categories.length
                      ? "انتخاب دسته‌بندی"
                      : "دسته‌بندی در دسترس نیست"}
                </option>

                {categories.map((category) => (
                  <option
                    key={category.id}
                    value={category.id}
                  >
                    {category.name}
                  </option>
                ))}

              </select>


              {activityTypesQuery.isError && (
                <div className="flex items-center justify-between gap-2 rounded-lg bg-error-container/40 p-3">

                  <p className="text-xs text-on-error-container">
                    دریافت دسته‌بندی‌ها ناموفق بود.
                  </p>

                  <button
                    type="button"
                    onClick={() => activityTypesQuery.refetch()}
                    className="shrink-0 text-xs font-bold text-primary"
                  >
                    تلاش مجدد
                  </button>

                </div>
              )}

              {!activityTypesQuery.isLoading &&
                !activityTypesQuery.isError &&
                categories.length === 0 && (
                  <p className="text-xs text-on-surface-variant">
                    هنوز دسته‌بندی معتبری از سرویس فعالیت دریافت نشده است.
                  </p>
                )}

            </Field>

          </div>

        </section>


        {/* Visibility */}

        <section className="space-y-5 rounded-2xl border border-outline-variant/30 bg-white p-5 shadow-sm sm:p-6">

          <SectionTitle
            icon="groups"
            title="دسترسی و نوع رقابت"
            description="مشخص کن چه کسانی می‌توانند چالش را ببینند و در آن شرکت کنند."
          />

          <Field label="سطح دسترسی" required>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">

              {VISIBILITIES.map((option) => {
                const selected =
                  form.visibility === option.value;

                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      createMutation.reset();
                      setForm((previous) => ({
                        ...previous,
                        visibility: option.value,
                      }));
                    }}
                    className={`flex items-start gap-3 rounded-xl border p-4 text-right transition ${
                      selected
                        ? "border-primary bg-primary-fixed/50 ring-2 ring-primary/10"
                        : "border-outline-variant/50 bg-surface-container-lowest hover:bg-surface-container-low"
                    }`}
                  >

                    <span
                      className={`material-symbols-outlined text-xl ${
                        selected ? "text-primary" : "text-outline"
                      }`}
                    >
                      {option.icon}
                    </span>

                    <span className="min-w-0">

                      <span className="block text-sm font-bold text-on-surface">
                        {option.label}
                      </span>

                      <span className="mt-1 block text-[11px] leading-5 text-on-surface-variant">
                        {option.description}
                      </span>

                    </span>

                  </button>
                );
              })}

            </div>

          </Field>


          <div className="rounded-xl border border-secondary/20 bg-secondary-container/15 p-4">

            <div className="flex items-center gap-3">

              <span className="material-symbols-outlined text-2xl text-secondary">
                person
              </span>

              <div>

                <p className="text-sm font-bold text-on-surface">
                  نوع رقابت: فردی
                </p>

                <p className="mt-1 text-xs leading-5 text-on-surface-variant">
                  در ساختار فعلی دیتابیس، حالت رقابت فردی فعال است.
                </p>

              </div>

            </div>

          </div>

        </section>


        {/* Difficulty and Reward */}

        <section className="space-y-5 rounded-2xl border border-outline-variant/30 bg-white p-5 shadow-sm sm:p-6">

          <SectionTitle
            icon="military_tech"
            title="دشواری و پاداش"
            description="سطح تلاش و امتیاز دریافتی در صورت تکمیل چالش را مشخص کن."
          />

          <Field label="سطح دشواری" required>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">

              {DIFFICULTIES.map((difficulty) => {
                const selected =
                  form.difficulty_level === difficulty.value;

                return (
                  <button
                    key={difficulty.value}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      createMutation.reset();
                      setForm((previous) => ({
                        ...previous,
                        difficulty_level: difficulty.value,
                      }));
                    }}
                    className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-right transition ${
                      selected
                        ? "border-primary bg-primary-fixed/50"
                        : "border-outline-variant/50 hover:bg-surface-container-low"
                    }`}
                  >

                    <span>

                      <span className="block text-sm font-bold text-on-surface">
                        {difficulty.label}
                      </span>

                      <span className="mt-1 block text-[11px] text-on-surface-variant">
                        {difficulty.description}
                      </span>

                    </span>

                    <span
                      className={`material-symbols-outlined ${
                        selected ? "text-primary" : "text-outline-variant"
                      }`}
                    >
                      {selected
                        ? "radio_button_checked"
                        : "radio_button_unchecked"}
                    </span>

                  </button>
                );
              })}

            </div>

          </Field>


          <Field
            label="پاداش XP"
            required
            hint="مقدار صفر به معنی بدون پاداش XP است. مقدار پاداش باید عدد صحیح و غیرمنفی باشد."
          >

            <div className="relative">

              <TextInput
                type="number"
                name="reward_xp"
                value={form.reward_xp}
                onChange={handleChange}
                min="0"
                step="1"
                required
                placeholder="مثلاً ۱۰۰"
                className="w-full rounded-xl border border-outline-variant/70 bg-surface-container-lowest px-4 py-3 pl-16 text-sm text-on-surface outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/10"
              />

              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xs font-extrabold text-primary">
                XP
              </span>

            </div>

          </Field>

        </section>


        {/* Schedule - Persian Calendar */}

        <section className="space-y-5 rounded-2xl border border-outline-variant/30 bg-white p-5 shadow-sm sm:p-6">

          <SectionTitle
            icon="calendar_month"
            title="زمان‌بندی چالش"
            description="تاریخ‌های شمسی و ساعت شروع، پایان و آخرین فرصت عضویت را مشخص کن."
          />

          <div className="grid grid-cols-1 gap-5 pt-2 md:grid-cols-2">

            <PersianDateTimePicker
              label="تاریخ و ساعت شروع"
              value={form.start_at}
              onChange={(value) =>
                handleDateChange("start_at", value)
              }
              required
              hint="تاریخ را از تقویم شمسی و ساعت را از انتخابگر زمان مشخص کن."
            />

            <PersianDateTimePicker
              label="تاریخ و ساعت پایان"
              value={form.end_at}
              onChange={(value) =>
                handleDateChange("end_at", value)
              }
              required
              hint="باید بعد از زمان شروع باشد."
            />

            <PersianDateTimePicker
              label="مهلت عضویت"
              value={form.join_deadline}
              onChange={(value) =>
                handleDateChange("join_deadline", value)
              }
              required
              hint="باید قبل از شروع یا هم‌زمان با آن باشد."
            />


            <div className="flex items-center gap-3 rounded-xl bg-surface-container-low p-4">

              <span className="material-symbols-outlined text-2xl text-primary">
                timer
              </span>

              <div>

                <p className="text-xs text-on-surface-variant">
                  مدت چالش
                </p>

                <p className="mt-1 text-sm font-bold text-on-surface">

                  {form.start_at &&
                    form.end_at &&
                    getDuration(
                      form.start_at,
                      form.end_at
                    ) !== null
                    ? `${formatNumber(
                        getDuration(
                          form.start_at,
                          form.end_at
                        )
                      )} روز`
                    : "پس از تعیین تاریخ‌ها محاسبه می‌شود"}

                </p>

              </div>

            </div>

          </div>


          <div className="flex items-start gap-3 rounded-xl bg-primary-fixed/30 p-4">

            <span className="material-symbols-outlined text-xl text-primary">
              info
            </span>

            <p className="text-xs leading-6 text-on-surface-variant">
              تاریخ‌ها در فرم به صورت شمسی نمایش داده می‌شوند؛
              اما برای ذخیره و ارسال به سرور، به تاریخ میلادی استاندارد
              تبدیل می‌شوند. ساعت انتخاب‌شده نیز بر اساس ساعت محلی
              مرورگر ثبت می‌شود.
            </p>

          </div>

        </section>


        {/* Capacity */}

        <section className="space-y-5 rounded-2xl border border-outline-variant/30 bg-white p-5 shadow-sm sm:p-6">

          <SectionTitle
            icon="groups_2"
            title="ظرفیت شرکت‌کنندگان"
            description="می‌توانی ظرفیت مشخص کنی یا اجازه عضویت نامحدود بدهی."
          />

          <Field
            label="حداکثر تعداد شرکت‌کنندگان"
            hint="خالی گذاشتن این فیلد به معنی ظرفیت نامحدود است."
          >

            <TextInput
              type="number"
              name="max_participants"
              value={form.max_participants}
              onChange={handleChange}
              min="1"
              step="1"
              placeholder="مثلاً ۵۰"
            />

          </Field>

          <div className="flex items-start gap-3 rounded-xl bg-surface-container-low p-4">

            <span className="material-symbols-outlined text-xl text-on-surface-variant">
              info
            </span>

            <p className="text-xs leading-6 text-on-surface-variant">
              پس از رسیدن به ظرفیت تعیین‌شده، امکان عضویت کاربران جدید
              باید توسط سرویس بک‌اند کنترل شود.
            </p>

          </div>

        </section>


        {/* Error */}

        {formError && (
          <div
            role="alert"
            className="rounded-xl border border-error/20 bg-error-container/40 px-4 py-3 text-sm leading-6 text-on-error-container"
          >
            {formError}
          </div>
        )}


        {/* Actions */}

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">

          <Link
            to="/challenges"
            className="flex items-center justify-center rounded-xl border border-outline-variant px-5 py-3 text-sm font-semibold text-on-surface-variant transition hover:bg-surface-container-low"
          >
            انصراف
          </Link>

          <button
            type="submit"
            disabled={
              activityTypesQuery.isLoading ||
              activityTypesQuery.isError ||
              categories.length === 0
            }
            className="flex items-center justify-center gap-2 rounded-xl bg-primary px-6 py-3 text-sm font-bold text-white shadow-md shadow-primary/20 transition hover:bg-primary-container disabled:cursor-not-allowed disabled:opacity-50"
          >

            <span className="material-symbols-outlined text-lg">
              visibility
            </span>

            بررسی و پیش‌نمایش چالش

          </button>

        </div>

      </form>

    </div>
  );
}
