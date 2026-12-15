const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
export async function ensureApiUser(token: string) {
  const response = await fetch(`${apiUrl}/api/v1/auth/bootstrap`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" } });
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { error?: { message?: string } } | null;
    throw new Error(body?.error?.message ?? "Could not prepare your Rent & Nest account.");
  }
}
