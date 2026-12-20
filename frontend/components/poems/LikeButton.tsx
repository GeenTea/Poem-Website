"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { formatCount } from "@/lib/utils";

type Props = {
  poemId: string;
  initialLiked: boolean;
  initialCount: number;
  /** Guests are sent to login and back to this poem instead of liking */
  signedIn: boolean;
};

class LikeRequestError extends Error {
  constructor(public status: number) {
    super(`Like request failed with status ${status}`);
  }
}

// POST likes, DELETE unlikes. The /api/... proxy adds the token.
async function sendLike(poemId: string, method: "POST" | "DELETE") {
  const res = await fetch(`/api/poems/${encodeURIComponent(poemId)}/likes`, { method });
  if (!res.ok) throw new LikeRequestError(res.status);
}

/**
 * Heart button with like count.
 * Optimistic: heart and count change immediately, the request follows.
 * On error, roll back.
 */
export function LikeButton({ poemId, initialLiked, initialCount, signedIn }: Props) {
  const router = useRouter();
  const [liked, setLiked] = useState(initialLiked);
  const [count, setCount] = useState(initialCount);
  const [pending, setPending] = useState(false);

  const label = `${formatCount(count)} ${count === 1 ? "like" : "likes"}`;
  const className =
    "glass-pill focus-ring inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium text-ink transition-colors disabled:opacity-70";

  if (!signedIn) {
    return (
      <Link href={`/login?next=${encodeURIComponent(`/poems/${poemId}`)}`} className={className} title="Sign in to like">
        <HeartIcon filled={false} />
        {label}
      </Link>
    );
  }

  async function toggle() {
    const next = !liked;
    setPending(true);
    setLiked(next);
    setCount((c) => Math.max(0, c + (next ? 1 : -1)));
    try {
      await sendLike(poemId, next ? "POST" : "DELETE");
      router.refresh(); // exact count from the server (the proxy already invalidated the feed)
    } catch (error) {
      // 409 (already liked) / 404 (no like): server already has the desired state
      const alreadyThere =
        error instanceof LikeRequestError && (error.status === 409 || error.status === 404);
      if (!alreadyThere) {
        setLiked(!next);
        setCount((c) => Math.max(0, c + (next ? -1 : 1)));
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={pending}
      aria-pressed={liked}
      aria-label={liked ? `Unlike (${label})` : `Like (${label})`}
      className={className}
    >
      <HeartIcon filled={liked} />
      {label}
    </button>
  );
}

function HeartIcon({ filled }: { filled: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={1.8}
      className={`h-4 w-4 text-berry transition-transform ${filled ? "scale-110" : ""}`}
      aria-hidden
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M12 20s-7-4.35-7-10a4 4 0 0 1 7-2.65A4 4 0 0 1 19 10c0 5.65-7 10-7 10Z"
      />
    </svg>
  );
}
