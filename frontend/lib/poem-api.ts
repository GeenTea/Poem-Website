// Server-side requests to NestJS (Server Components). Not used in the browser;
// mutations from the browser go through lib/poems-client-api.ts.
import { requestBackendHeaders } from "@/lib/backend-request-headers";
import type { PoemStatus } from "@/types/poem";
import type { AuthorProfile, FollowUser } from "@/types/user";

export interface PoemDto {
  id: string;
  title: string;
  content: string;
  status: PoemStatus;
  viewCount: number;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  hiddenById: string | null;
  hiddenAt: string | null;
  author: {
    id: string;
    username: string;
    displayName: string | null;
    avatarUrl: string | null;
  };
  tags?: Array<{ tag: { name: string; slug: string } }>;
  _count?: { likes: number; comments: number };
}

export interface TagDto{
  id: string;
  slug: string;
  name: string;
  _count: {poems: number}
}

export interface PoemFilters {
  tag?: string;
  q?: string;
  /** author's username */
  author?: string;
}

export class ApiError extends Error{
  constructor(
    public status: number,
    message: string,
  ){
    super(message)
  }
}

const API_URL = process.env.API_URL ?? "http://localhost:3001";

/**
 * Public data is cached for 60 s and tagged "poems".
 * The app/api/[...path] proxy invalidates this tag after any poem change,
 * so the feed updates right away instead of a minute later.
 */
async function request<T>(path: string): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, { next: { revalidate: 60, tags: ["poems"] } });
  if (!res.ok) {
    throw new ApiError(res.status, `API ${path} response ${res.status}`);
  }
  return res.json() as Promise<T>;
}

/** Private data (own poems, drafts): with the token, no caching. */
async function requestWithToken<T>(path: string, token: string): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    headers: { Authorization: `Bearer ${token}`, ...(await requestBackendHeaders()) },
    cache: "no-store",
  });
  if (!res.ok) {
    throw new ApiError(res.status, `API ${path} response ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export function fetchPoems({tag, q, author} : PoemFilters = {}) {
  const params = new URLSearchParams();
  if(tag) params.set("tag", tag);
  if(q) params.set("q", q)
  if(author) params.set("author", author)

  const query = params.toString();

  return request<PoemDto[]>(`/poems/findall${query ? `?${query}` : "" }`);
}

/** Published poems only; otherwise 404 */
export function fetchPoemById(id: string) {
  return request<PoemDto>(`/poems/findPoem/${encodeURIComponent(id)}`);
}

/** Draft/hidden poem: any status for the author, hidden ones for moderators. Otherwise 404 */
export function fetchPrivatePoem(id: string, token: string) {
  return requestWithToken<PoemDto>(`/poems/${encodeURIComponent(id)}/private`, token);
}

/** All poems of the current user, any status */
export function fetchMyPoems(token: string) {
  return requestWithToken<PoemDto[]>("/poems/mine", token);
}

export function fetchTags(){
  return request<TagDto[]>("/tags")
}

/** Public author profile. Not cached: the follower count changes with every follow */
export async function fetchAuthorProfile(username: string) {
  const path = `/users/${encodeURIComponent(username)}/profile`;
  const res = await fetch(`${API_URL}${path}`, { headers: await requestBackendHeaders(), cache: "no-store" });
  if (!res.ok) throw new ApiError(res.status, `API ${path} response ${res.status}`);
  return res.json() as Promise<AuthorProfile>;
}

/** Followers or following of a user. Not cached: changes with every follow */
export async function fetchFollowList(userId: string, kind: "followers" | "following") {
  const path = `/users/${encodeURIComponent(userId)}/${kind}`;
  const res = await fetch(`${API_URL}${path}`, { headers: await requestBackendHeaders(), cache: "no-store" });
  if (!res.ok) throw new ApiError(res.status, `API ${path} response ${res.status}`);
  return res.json() as Promise<FollowUser[]>;
}

/** Whether the current user follows the author */
export function fetchIsFollowing(authorId: string, token: string) {
  return requestWithToken<{ following: boolean }>(`/users/${encodeURIComponent(authorId)}/follow`, token);
}

/** Whether the current user liked the poem */
export function fetchIsLiked(poemId: string, token: string) {
  return requestWithToken<{ liked: boolean }>(`/poems/${encodeURIComponent(poemId)}/likes/me`, token);
}
