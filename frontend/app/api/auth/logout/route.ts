import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { backendHeaders } from "../client-headers";

// Logout: close the session on the backend and clear the cookies.
// If the accessToken expired, proxy.ts has already refreshed it before we get here,
// so the backend session is closed too. Cookies are cleared either way.
export async function POST(request: Request){
    const cookieStore = await cookies()
    const token = cookieStore.get("accessToken")?.value

    if(token){
        try {
            await fetch(`${process.env.API_URL}/auth/logout`, {
                method: 'POST',
                headers:{
                    ...backendHeaders(request.headers),
                    Authorization: `Bearer ${token}`
                }
            })
        }catch(error){
            console.error(error)
        }
    }

    cookieStore.delete("accessToken")
    cookieStore.delete("refreshToken")

    return NextResponse.json({ok:true})
}
