
const variants = {
  primary:
    "bg-primary text-white hover:bg-primary-container shadow-lg shadow-primary/20",
  secondary:
    "bg-surface-low text-on-surface hover:bg-surface-high",
  outline:
    "border border-outline-variant text-on-surface hover:bg-surface-low",
  ghost:
    "text-primary hover:bg-primary-fixed/40",
};

function Button({
  children,
  type = "button",
  variant = "primary",
  loading = false,
  disabled = false,
  className = "",
  ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`
        inline-flex items-center justify-center gap-2
        rounded-lg px-5 py-3
        font-semibold transition-all duration-200
        active:scale-[0.99]
        disabled:cursor-not-allowed disabled:opacity-60
        ${variants[variant] || variants.primary}
        ${className}
      `}
      {...props}
    >
      {loading && (
        <span className="material-symbols-outlined animate-spin text-xl">
          progress_activity
        </span>
      )}

      {children}
    </button>
  );
}

export default Button;
