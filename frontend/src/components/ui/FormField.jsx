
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
          type={type}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          autoComplete={autoComplete}
          required={required}
          className="w-full rounded-lg bg-surface-low py-3 pr-12 pl-4 text-sm text-on-surface outline-none transition-all placeholder:text-outline/70 focus:bg-white focus:ring-2 focus:ring-primary/20"
        />
      </div>
    </div>
  );
}

export default FormField;
