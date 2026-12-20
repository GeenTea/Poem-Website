import type { Metadata } from "next";
import { FollowListPage, followListMetadata } from "@/components/authors/FollowListPage";

// Author's followers. All the logic lives in the shared FollowListPage (which also renders /following)

export async function generateMetadata(props: PageProps<"/authors/[username]/followers">): Promise<Metadata> {
  const { username } = await props.params;
  return followListMetadata(username, "followers");
}

export default async function FollowersPage(props: PageProps<"/authors/[username]/followers">) {
  const { username } = await props.params;
  return <FollowListPage username={username} kind="followers" />;
}
