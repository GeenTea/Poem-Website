export interface CommentAuthor {
  id?: string;
  username: string;
  displayName: string | null;
  avatarUrl?: string | null;
}

/** Comment as returned by NestJS (`/poems/:poemId/comments`). */
export interface PoemComment {
  id: string;
  content: string;
  parentId: string | null;
  poemId: string;
  authorId: string;
  isEdited: boolean;
  createdAt: string;
  author?: CommentAuthor;
  _count?: { replies: number };
}

/** Current user (response of `/auth/me`). */
export interface CommentViewer extends CommentAuthor {
  id: string;
  role?: "USER" | "MODERATOR" | "ADMIN";
}
