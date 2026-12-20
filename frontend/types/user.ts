export type Role = "USER" | "MODERATOR" | "ADMIN";

/** Current user: response of `GET /auth/me`. */
export interface User {
  id: string
  username: string
  displayName: string | null
  avatarUrl: string | null
  email: string
  role: Role
}

/** Moderator or admin: can hide others' poems and see reports. */
export function isModerator(user: Pick<User, "role"> | null | undefined) {
  return user?.role === "MODERATOR" || user?.role === "ADMIN";
}

/** Public author profile: response of `GET /users/:username/profile` */
export interface AuthorProfile {
  id: string
  username: string
  displayName: string | null
  bio: string | null
  avatarUrl: string | null
  createdAt: string
  /** Account is banned: show a placeholder with no poems (stats are zero) */
  suspended?: boolean
  stats: {
    /** Published poems */
    poems: number
    /** Likes on published poems */
    likes: number
    /** Followers of the author */
    followers: number
    /** Authors the user follows */
    following: number
  }
}

/** Person in a followers / following list: response of `GET /users/:id/followers` and `/following` */
export interface FollowUser {
  id: string
  username: string
  displayName: string | null
  avatarUrl: string | null
}
