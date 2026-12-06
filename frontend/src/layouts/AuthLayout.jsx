
function AuthLayout({ children, sidebar, footer }) {
  return (
    <main className="flex min-h-screen w-full items-center justify-center bg-surface p-4 md:p-10">

      <div className="my-auto flex w-full max-w-6xl flex-col items-stretch justify-center gap-6 lg:flex-row lg:gap-10">

        <section className="relative flex w-full flex-col justify-between overflow-hidden rounded-xl bg-white p-6 shadow-xl md:p-10 lg:w-7/12">

          <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-primary/10 blur-3xl" />

          <div className="pointer-events-none absolute -bottom-20 -left-20 h-64 w-64 rounded-full bg-secondary/10 blur-2xl" />

          <div className="relative z-10">
            {children}
          </div>

          {footer && (
            <footer className="relative z-10 mt-8 border-t border-surface-highest pt-6 text-center">
              {footer}
            </footer>
          )}

        </section>

        {sidebar}

      </div>

    </main>
  );
}

export default AuthLayout;
