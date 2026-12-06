
function FormField({
  id,
  label,
  icon,
  type = "text",
  value,
  onChange,
  placeholder,
  autoComplete,
  required = false,
  dir = "rtl",
  error,
  maxLength,
  minLength,
  inputMode,
  pattern,
}) {
  return (
    <div className="space-y-2">
      <label
        htmlFor={id}
        className="block text-sm font-semibold text-on-surface"
      >
        {label}
      </label>

      <div className="relative flex items-center">
        {icon && (
          <span className="material-symbols-outlined absolute right-3.5 text-outline">
            {icon}
          </span>
        )}

        <input
          id={id}
          name={id}
          type={type}
          dir={dir}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          autoComplete={autoComplete}
          required={required}
          maxLength={maxLength}
          minLength={minLength}
          inputMode={inputMode}
          pattern={pattern}
          aria-invalid={Boolean(error)}
          className={`w-full rounded-lg bg-surface-low py-3 px-4 text-sm text-on-surface outline-none transition-all placeholder:text-outline/70 focus:bg-white focus:ring-2 focus:ring-primary/20 ${
            icon ? "pr-12" : ""
          } ${error ? "ring-2 ring-red-300" : ""}`}
        />
      </div>

      {error && (
        <p className="text-xs text-red-600" role="alert">
          {Array.isArray(error) ? error[0] : error}
        </p>
      )}
    </div>
  );
}

export default FormField;
