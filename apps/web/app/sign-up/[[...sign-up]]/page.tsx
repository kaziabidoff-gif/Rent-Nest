import { SignUp } from "@clerk/nextjs";
export default function SignUpPage() {
  return (
    <main style={{ display: "grid", placeItems: "center", padding: "70px 20px" }}>
      <SignUp
        routing="path"
        path="/sign-up"
        signInUrl="/sign-in"
        fallbackRedirectUrl="/dashboard"
      />
    </main>
  );
}
