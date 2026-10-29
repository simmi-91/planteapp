export function LoginPage() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-8 px-6 text-center">
      <img src="/icon.svg" alt="" className="size-20" />
      <div>
        <h1 className="text-3xl font-bold">Planteapp</h1>
        <p className="mt-2 text-subtle">Logg inn for å se plantene dine.</p>
      </div>
      <a href="/api/auth/google" className="rounded-full bg-primary px-6 py-3 font-semibold text-on-primary">
        Logg inn med Google
      </a>
      {import.meta.env.DEV && (
        <a href="/api/auth/dev-login" className="text-sm text-subtle underline">
          Dev-innlogging
        </a>
      )}
    </div>
  );
}
