import { SignIn } from "@clerk/nextjs";
export default function SignInPage() {
  return (
    <main style={{ display: "grid", placeItems: "center", padding: "70px 20px" }}>
      <SignIn
        routing="path"
        path="/sign-in"
        signUpUrl="/sign-up"
        fallbackRedirectUrl="/dashboard"
        signUpFallbackRedirectUrl="/dashboard"
      />
    </main>
  );
}
