// Server-only module: importing it from a client component fails the build with a clear error
import "server-only";

import type { Poem, Tag } from "@/types/poem";
import type { AuthorProfile, FollowUser } from "@/types/user";
import {
  ApiError,
  fetchAuthorProfile,
  fetchFollowList,
  fetchIsFollowing,
  fetchIsLiked,
  fetchMyPoems,
  fetchPoemById,
  fetchPoems,
  fetchPrivatePoem,
  fetchTags,
  type PoemDto,
  type PoemFilters,
} from "@/lib/poem-api";
import { getAccessToken } from "@/lib/auth";
import { getReadingMinutes } from "@/lib/utils";

function toPoem(dto: PoemDto): Poem {
  const text = dto.content ?? "";

  return {
    id: dto.id,
    title: dto.title?.trim() || "No name",
    text,
    status: dto.status,
    publishedAt: dto.publishedAt ?? dto.createdAt,
    updatedAt: dto.updatedAt,
    hiddenById: dto.hiddenById ?? null,
    hiddenAt: dto.hiddenAt ?? null,
    readingMinutes: getReadingMinutes(text),
    tags: (dto.tags ?? []).map(({ tag }) => tag),
    author: {
      id: dto.author.id,
      username: dto.author.username,
      displayName: dto.author.displayName || dto.author.username,
      avatarUrl: dto.author.avatarUrl,
    },
    stats: {
      likes: dto._count?.likes ?? 0,
      comments: dto._count?.comments ?? 0,
    },
  };
}

export async function getPoems(filters: PoemFilters ={}): Promise<Poem[]> {
  const dtos = await fetchPoems(filters);
  return dtos.map(toPoem);
}

/** A published poem (visible to everyone) */
export async function getPoem(id: string): Promise<Poem> {
  return toPoem(await fetchPoemById(id));
}

/**
 * Poem for the current viewer: the public one first, and if it's not there (404),
 * the private one (author's draft, or hidden one for author/moderator). No access -> ApiError 404.
 */
export async function getPoemForViewer(id: string): Promise<Poem> {
  try {
    return await getPoem(id);
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 404) throw error;
    const token = await getAccessToken();
    if (!token) throw error;
    return toPoem(await fetchPrivatePoem(id, token));
  }
}

/** All poems of the current user (any status). Guest -> empty list */
export async function getMyPoems(): Promise<Poem[]> {
  const token = await getAccessToken();
  if (!token) return [];
  return (await fetchMyPoems(token)).map(toPoem);
}

/** Tags that have poems, for the filter on the home page */
export async function getTags(): Promise<Tag[]>{
  const dtos = await fetchTags()
  return dtos.filter((t) => t._count.poems > 0).map(({name, slug})=> ({name,slug}));
}

/** All tags, for the editor's picker */
export async function getAllTags(): Promise<Tag[]> {
  const dtos = await fetchTags();
  return dtos.map(({ name, slug }) => ({ name, slug })).sort((a, b) => a.name.localeCompare(b.name));
}

/** Author profile by username. Not found -> ApiError 404 */
export function getAuthorProfile(username: string): Promise<AuthorProfile> {
  return fetchAuthorProfile(username);
}

export type FollowListKind = "followers" | "following";

/** Followers or following of a user (newest first) */
export function getFollowList(userId: string, kind: FollowListKind): Promise<FollowUser[]> {
  return fetchFollowList(userId, kind);
}

/**
 * IDs of everyone the viewer follows. Lets the list render Follow/Following buttons
 * right away, with one request instead of one per person.
 */
export async function getViewerFollowingIds(viewerId: string): Promise<Set<string>> {
  try {
    const list = await fetchFollowList(viewerId, "following");
    return new Set(list.map((u) => u.id));
  } catch {
    return new Set(); // request failed, buttons just show Follow
  }
}

/** Whether the current user follows the author. Guest or error -> false */
export async function getIsFollowing(authorId: string): Promise<boolean> {
  const token = await getAccessToken();
  if (!token) return false;
  try {
    return (await fetchIsFollowing(authorId, token)).following;
  } catch {
    return false;
  }
}

/** Whether the current user liked the poem. Guest or error -> false */
export async function getIsLiked(poemId: string): Promise<boolean> {
  const token = await getAccessToken();
  if (!token) return false;
  try {
    return (await fetchIsLiked(poemId, token)).liked;
  } catch {
    return false;
  }
}
