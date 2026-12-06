
import Button from "../../../components/ui/Button";
import Alert from "../../../components/ui/Alert";

function InterestsSelector({
  categories = [],
  selectedIds = [],
  onToggle,
  onSave,
  loading = false,
  error = "",
  success = "",
  isDirty = false,
}) {
  return (
    <section className="rounded-2xl border border-surface-highest bg-white p-5 shadow-sm sm:p-7">

      {/* Header */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">

        <div className="flex items-center gap-3">

          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary-fixed text-primary">
            <span className="material-symbols-outlined text-2xl">
              interests
            </span>
          </div>

          <div>
            <h2 className="font-bold text-on-surface">
              علاقه‌مندی‌های من
            </h2>

            <p className="mt-1 text-xs text-outline">
              زمینه‌هایی که به آن‌ها علاقه داری انتخاب کن.
            </p>
          </div>

        </div>

        <span className="rounded-full bg-primary-fixed px-3 py-1.5 text-xs font-bold text-primary">
          {selectedIds.length} انتخاب شده
        </span>

      </div>

      {/* Description */}
      <p className="mb-5 text-sm leading-7 text-on-surface-variant">
        با انتخاب علاقه‌مندی‌ها، می‌توانیم فعالیت‌ها و پیشنهادهای
        مرتبط‌تری برای مسیر رشد فردی تو ارائه کنیم.
      </p>

      {/* Categories */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">

        {categories.map((category) => {
          const isSelected = selectedIds.some(
            (id) => String(id) === String(category.id)
          );

          return (
            <button
              key={category.id}
              type="button"
              onClick={() => onToggle(category.id)}
              aria-pressed={isSelected}
              className={`
                group flex items-start gap-3 rounded-xl border p-4 text-right
                transition-all duration-200
                ${
                  isSelected
                    ? "border-primary bg-primary-fixed/40 shadow-sm"
                    : "border-surface-highest bg-white hover:border-primary/50 hover:bg-surface-low"
                }
              `}
            >

              {/* Icon */}
              <div
                className={`
                  flex h-12 w-12 shrink-0 items-center justify-center rounded-xl transition-colors
                  ${
                    isSelected
                      ? "bg-primary text-white"
                      : "bg-surface-low text-on-surface-variant group-hover:text-primary"
                  }
                `}
              >
                <span className="material-symbols-outlined text-2xl">
                  {category.icon || "category"}
                </span>
              </div>

              {/* Content */}
              <div className="min-w-0 flex-1">

                <div className="flex items-start justify-between gap-2">

                  <span className="text-sm font-bold leading-6 text-on-surface">
                    {category.name}
                  </span>

                  <span
                    className={`
                      material-symbols-outlined text-xl
                      ${
                        isSelected
                          ? "text-primary"
                          : "text-outline"
                      }
                    `}
                  >
                    {isSelected
                      ? "check_circle"
                      : "radio_button_unchecked"}
                  </span>

                </div>

                <p className="mt-2 text-xs leading-6 text-on-surface-variant">
                  {category.description}
                </p>

              </div>

            </button>
          );
        })}

      </div>

      {/* Feedback */}
      <div className="mt-6 space-y-3">

        {error && (
          <Alert type="error">
            {error}
          </Alert>
        )}

        {success && (
          <Alert type="success">
            {success}
          </Alert>
        )}

        {!selectedIds.length && (
          <p className="text-xs text-amber-600">
            برای ثبت علاقه‌مندی‌ها حداقل یک دسته‌بندی انتخاب کن.
          </p>
        )}

        {/* Save */}
        <div className="flex flex-col items-start justify-between gap-3 border-t border-surface-highest pt-5 sm:flex-row sm:items-center">

          <p className="text-xs text-outline">
            {isDirty
              ? "تغییرات ذخیره نشده‌اند."
              : "اطلاعات علاقه‌مندی‌های تو ذخیره شده است."}
          </p>

          <Button
            type="button"
            loading={loading}
            disabled={
              loading ||
              selectedIds.length === 0 ||
              !isDirty
            }
            onClick={onSave}
            className="w-full sm:w-auto"
          >
            <span className="material-symbols-outlined">
              save
            </span>

            ذخیره علاقه‌مندی‌ها
          </Button>

        </div>

      </div>

    </section>
  );
}

export default InterestsSelector;
