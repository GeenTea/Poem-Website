"use client"

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { EyeClosed, EyeIcon } from "lucide-react";




type LoginFormProps = {
  /** Where to go after success (already validated by getSafeRedirect) */
  next?: string;
};

export function LoginForm({ next = "/" }: LoginFormProps) {
  const [email, setEmail] = useState<string>("")
  const [password, setPassword] = useState<string>("")
  const [error,setError] = useState<string[]>([])
  const [loading, setLoading] = useState<boolean>(false)
  const [showPassword, setShowPassword] =useState<boolean>(false)
  const router = useRouter()



  async function handleLogin(event:React.SubmitEvent<HTMLFormElement>){
    event.preventDefault();

    setLoading(true)
    setError([])

    try{
      const response = await fetch("/api/auth/login", {
        method:"POST",
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email,
          password
        }),
      })

      const data = await response.json();

      // 403 means the account is banned: show a clear message instead of the backend error
      if(response.status === 403){
        setError(["Your account has been suspended."])
        return
      }

      if(!response.ok){
        const message = Array.isArray(data.message)? data.message:[data.message]
        setError(message)
        return
      }

      router.replace(next)
      // The layout (and header) doesn't re-render on navigation, so refresh to
      // refetch server components with the new cookie
      router.refresh()
    }catch(error){
      if(error instanceof Error){
        setError(prev=>[...prev,error.message])
      }else{
        setError(prev=>[...prev,'Undifindet error'])
      }
    }

    finally{
      setLoading(false)
    }
  }

  return(
    <div className="flex items-center justify-center h-screen">
      <form onSubmit={handleLogin} method="post" className="rounded-2xl w-150 auth-card">
        <div className="flex flex-col px-14 py-25 gap-3">
          <h2 className="text-[45px] font-semibold mb-10 text-center">Sign in</h2>

          <label htmlFor="email" className="text-[17px]">Email address</label>
          <input 
            type="email" 
            name="email" 
            id="email" 
            placeholder="Enter your email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="border border-hairline rounded-lg py-1.5 px-6 w-full"
          />

          <div className="flex items-center justify-between">
            <label htmlFor="password" className="text-[17px]">Password</label>
            <Link href="/forgot-password" className="text-[17px]">Forgot Password?</Link>
          </div>

          
          <div className="relative">
            <input 
              type={showPassword? 'text':'password'}
              name="password" 
              id="password"
              placeholder="Enter your password"
              value={password}
              onChange={(event)=>setPassword(event.target.value)}
              className="border border-hairline rounded-lg py-1.5 px-6 pr-11  w-full"
            />
            <button 
              type="button"
              onClick={() => setShowPassword(prev => !prev)}
              aria-label={showPassword? 'hide password':'show password'}
              className="absolute right-3 top-1/2 -translate-y-1/2"
            >
              {showPassword? <EyeClosed />:<EyeIcon/>}
            </button>
          </div>

          <div>
            <Link href={next === "/" ? '/register' : `/register?next=${encodeURIComponent(next)}`} className="text-[15px] hover:text-red-400">
              Create account
            </Link>
          </div>
          
          {error&&error.map((message, index)=>(
            <div key={index}>
              <p className="text-[var(--berry)] w-full max-w-md">{message}</p>
            </div>
              )
            )
          }

          <button 
            type="submit"
            disabled={loading}
            className="hover:cursor-pointer mt-4 bg-[var(--berry)] w-full py-6 text-amber-50 rounded-2xl hover:opacity-90 font-bold text-[20px] "
          >
            {loading ? 'Loading in':'login'}
          </button>
        </div>
      </form>
    </div>
  );
}

export default LoginForm;
