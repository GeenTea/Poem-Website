import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { backendHeaders, errorHeaders } from "../../auth/client-headers";

// Own handler instead of the generic proxy: after a successful delete we have to clear
// the httpOnly token cookies, and the browser can't do that itself.
export async function POST(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get("accessToken")?.value;
  if (!token) {
    return NextResponse.json({ message: "Your session has expired. Please sign in again." }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));

  try {
    const response = await fetch(`${process.env.API_URL}/users/me`, {
      method: "DELETE",
      headers: { ...backendHeaders(request.headers), "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ password: body.password }),
      cache: "no-store",
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      // Pass the error through as-is (e.g. 400 "Password is incorrect") so the dialog can show it
      return NextResponse.json(data, { status: response.status, headers: errorHeaders(response) });
    }

    // Account is gone: clear the token cookies
    cookieStore.delete("accessToken");
    cookieStore.delete("refreshToken");
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Delete account error:", error);
    return NextResponse.json({ message: "API is unavailable" }, { status: 502 });
  }
}
