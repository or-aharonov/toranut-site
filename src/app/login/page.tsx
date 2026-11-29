import { LoginButton } from "./LoginButton";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-4 py-16">
      <h1 className="text-3xl font-bold tracking-tight">Toranut</h1>
      <p style={{ color: "var(--muted)" }}>Sign in with your Google account.</p>
      {error && (
        <p role="alert" className="text-sm text-red-600">
          Sign-in failed. Please try again.
        </p>
      )}
      <LoginButton />
    </main>
  );
}
