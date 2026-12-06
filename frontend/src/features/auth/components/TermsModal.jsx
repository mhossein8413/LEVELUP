
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

function TermsModal({ open, onClose, onRead }) {
  const scrollRef = useRef(null);
  const [hasReachedEnd, setHasReachedEnd] = useState(false);

  useEffect(() => {
    if (!open) return;

    setHasReachedEnd(false);

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleEscape = (event) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    document.addEventListener("keydown", handleEscape);

    const frame = requestAnimationFrame(() => {
      const element = scrollRef.current;

      if (element && element.scrollHeight <= element.clientHeight + 2) {
        setHasReachedEnd(true);
      }
    });

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleEscape);
      cancelAnimationFrame(frame);
    };
  }, [open, onClose]);

  const handleScroll = () => {
    const element = scrollRef.current;

    if (!element) return;

    const reachedEnd =
      element.scrollHeight -
        element.scrollTop -
        element.clientHeight <= 12;

    if (reachedEnd) {
      setHasReachedEnd(true);
    }
  };

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[99999] isolate flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="terms-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">

        {/* Header */}
        <header className="flex shrink-0 items-center justify-between border-b border-surface-highest p-5">

          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-100 text-amber-600">
              <span className="material-symbols-outlined text-3xl">
                workspace_premium
              </span>
            </div>

            <div>
              <h2
                id="terms-title"
                className="font-bold text-on-surface"
              >
                منشور و قوانین LEVEL UP
              </h2>

              <p className="text-xs text-outline">
                قوانین عضویت و رقابت سالم
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="بستن قوانین"
            className="rounded-lg p-2 text-outline hover:bg-surface-low"
          >
            <span className="material-symbols-outlined">
              close
            </span>
          </button>

        </header>

        {/* Progress */}
        <div className="flex shrink-0 items-center justify-between bg-primary-fixed/40 px-5 py-3 text-xs">

          <span className="font-semibold text-primary">
            {hasReachedEnd
              ? "مطالعه متن کامل شد"
              : "برای پذیرش، متن را تا انتها مطالعه کنید"}
          </span>

          <span className="material-symbols-outlined text-primary">
            {hasReachedEnd ? "verified" : "menu_book"}
          </span>

        </div>

        {/* Scrollable Content */}
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className="space-y-5 overflow-y-auto p-5 text-sm leading-8 text-on-surface-variant"
          style={{ maxHeight: "55vh" }}
        >

          <section>
            <h3 className="mb-2 font-bold text-on-surface">
              ۱. هدف و فلسفه LEVEL UP
            </h3>

            <p>
              LEVEL UP بستری برای رشد فردی، ایجاد عادت‌های مثبت،
              مدیریت زمان و بهبود مستمر است. هدف ما ایجاد محیطی
              سالم، انگیزشی و دوستانه است تا کاربران بتوانند
              مسیر پیشرفت خود را دنبال کنند.
            </p>
          </section>

          <section>
            <h3 className="mb-2 font-bold text-on-surface">
              ۲. اطلاعات حساب کاربری
            </h3>

            <p>
              کاربر متعهد است هنگام ثبت‌نام اطلاعات صحیح و متعلق
              به خود را وارد کند. ایجاد حساب‌های جعلی، استفاده
              از هویت دیگران یا ارائه اطلاعات گمراه‌کننده مجاز نیست.
            </p>
          </section>

          <section>
            <h3 className="mb-2 font-bold text-on-surface">
              ۳. رقابت سالم و منصفانه
            </h3>

            <p>
              امتیازها و دستاوردهای LEVEL UP باید حاصل فعالیت
              واقعی کاربر باشند. استفاده از ربات، دستکاری
              درخواست‌های شبکه، ثبت فعالیت غیرواقعی یا هر روش
              تقلب برای افزایش امتیاز ممنوع است.
            </p>
          </section>

          <section>
            <h3 className="mb-2 font-bold text-on-surface">
              ۴. رفتار محترمانه
            </h3>

            <p>
              تمام کاربران موظف‌اند با احترام با یکدیگر تعامل
              کنند. توهین، تهدید، آزار، تبعیض، انتشار محتوای
              نامناسب و ایجاد مزاحمت برای سایر اعضا برخلاف
              اصول جامعه LEVEL UP است.
            </p>
          </section>

          <section>
            <h3 className="mb-2 font-bold text-on-surface">
              ۵. مسئولیت فعالیت‌ها
            </h3>

            <p>
              هر کاربر مسئول فعالیت‌هایی است که از طریق حساب
              او انجام می‌شود. کاربر باید از اطلاعات ورود خود
              محافظت کند و از در اختیار گذاشتن رمز عبور به
              دیگران خودداری کند.
            </p>
          </section>

          <section>
            <h3 className="mb-2 font-bold text-on-surface">
              ۶. حریم خصوصی
            </h3>

            <p>
              اطلاعات کاربران مطابق سیاست حفظ حریم خصوصی و
              برای ارائه و بهبود خدمات پردازش می‌شود. کاربران
              باید در انتخاب اطلاعات نمایشی و تنظیمات حریم
              خصوصی خود دقت کنند.
            </p>
          </section>

          <section>
            <h3 className="mb-2 font-bold text-on-surface">
              ۷. محتوای کاربران
            </h3>

            <p>
              مسئولیت محتوایی که کاربر در بخش‌های مختلف پلتفرم
              منتشر می‌کند بر عهده خود اوست. انتشار محتوای
              غیرقانونی، ناقض حقوق دیگران یا مغایر با قوانین
              پلتفرم ممنوع است.
            </p>
          </section>

          <section>
            <h3 className="mb-2 font-bold text-on-surface">
              ۸. نظارت بر تخلفات
            </h3>

            <p>
              در صورت مشاهده تخلف یا سوءاستفاده، تیم مدیریت
              می‌تواند متناسب با شدت و تکرار تخلف، دسترسی‌های
              مرتبط را بررسی و محدود کند. در موارد جدی امکان
              تعلیق یا مسدودسازی حساب وجود دارد.
            </p>
          </section>

          <section>
            <h3 className="mb-2 font-bold text-on-surface">
              ۹. به‌روزرسانی قوانین
            </h3>

            <p>
              ممکن است با توسعه خدمات، قوانین و امکانات
              پلتفرم به‌روزرسانی شوند. نسخه جدید قوانین پیش
              از اعمال، در اختیار کاربران قرار خواهد گرفت.
            </p>
          </section>

          <section>
            <h3 className="mb-2 font-bold text-on-surface">
              ۱۰. پذیرش منشور
            </h3>

            <p>
              با پذیرش این قوانین، کاربر تأیید می‌کند که
              مفاد منشور را مطالعه کرده، آن‌ها را درک کرده
              و متعهد به رعایت اصول استفاده منصفانه،
              مسئولانه و محترمانه از LEVEL UP است.
            </p>
          </section>

          <div className="rounded-xl bg-secondary-fixed/30 p-4 text-secondary">

            <div className="flex items-center gap-2 font-bold">
              <span className="material-symbols-outlined">
                stars
              </span>

              قانون طلایی LEVEL UP
            </div>

            <p className="mt-2 text-sm leading-7">
              هدف ما بهتر شدن نسبت به دیروز است، نه شکست دادن
              دیگران به هر قیمتی. صادقانه پیشرفت کن و به رشد
              دیگران هم احترام بگذار.
            </p>

          </div>

        </div>

        {/* Footer */}
        <footer className="shrink-0 border-t border-surface-highest bg-surface-low p-4">

          {!hasReachedEnd && (
            <p className="mb-3 text-center text-xs text-outline">
              برای فعال شدن دکمه تأیید، تا انتهای متن اسکرول کنید.
            </p>
          )}

          <button
            type="button"
            disabled={!hasReachedEnd}
            onClick={onRead}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary py-3 font-bold text-white transition-all hover:bg-primary-container disabled:cursor-not-allowed disabled:opacity-40"
          >
            <span className="material-symbols-outlined">
              verified
            </span>

            متن را مطالعه کردم
          </button>

        </footer>

      </div>
    </div>,
    document.body
  );
}

export default TermsModal;
