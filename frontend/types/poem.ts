export interface Tag {
  name: string;
  slug: string;
}

export interface Author {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
}

/** DRAFT is visible only to the author, PUBLISHED is public, ARCHIVED is hidden */
export type PoemStatus = "DRAFT" | "PUBLISHED" | "ARCHIVED";

export interface Poem {
  id: string;
  title: string;
  text: string;
  status: PoemStatus;
  /** Publish date; for a draft, the creation date */
  publishedAt: string;
  updatedAt: string;
  /** Who hid it (author or moderator); null if not hidden */
  hiddenById: string | null;
  hiddenAt: string | null;
  readingMinutes: number;
  tags: Tag[];
  author: Author;
  stats: {
    likes: number;
    comments: number;
  };
}
