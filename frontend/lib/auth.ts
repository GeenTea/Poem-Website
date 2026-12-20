// Server-only module: importing it from a client component fails the build with a clear error
import "server-only";
import { requestBackendHeaders } from "@/lib/backend-request-headers";

import { cookies } from "next/headers";
import type { User } from "@/types/user";

/** accessToken from the httpOnly cookie (server only) */
export async function getAccessToken() {
    return (await cookies()).get("accessToken")?.value ?? null
}

export async function getCurrentUser(): Promise<User | null>{
    const cookieStore = await cookies()
    const token = cookieStore.get("accessToken")?.value

    if(!token) return null

    try{
        const response = await fetch(`${process.env.API_URL}/auth/me`, {
            method: "GET",
            headers:{
                Authorization: `Bearer ${token}`,
                ...(await requestBackendHeaders()),
            },
            cache:"no-store",
        })

        if (!response.ok) return null

        return await response.json()
    }catch(error){
        console.error(error)
        return null
    }
}