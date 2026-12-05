
function Alert({ type = "error", children }) {
  const styles = {
    error: "bg-red-50 text-red-700 border-red-200",
    success: "bg-green-50 text-green-700 border-green-200",
    info: "bg-blue-50 text-blue-700 border-blue-200",
  };

  const icons = {
    error: "error",
    success: "check_circle",
    info: "info",
  };

  if (!children) return null;

  return (
    <div
      role="alert"
      className={`flex items-start gap-2 rounded-lg border p-3 text-sm ${styles[type]}`}
    >
      <span className="material-symbols-outlined text-xl">
        {icons[type]}
      </span>

      <span>{children}</span>
    </div>
  );
}

export default Alert;
