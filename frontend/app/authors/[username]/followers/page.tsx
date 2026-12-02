import type { Metadata } from "next";
import { FollowListPage, followListMetadata } from "@/components/authors/FollowListPage";

// Подписчики автора. Вся логика — в общем FollowListPage (он же рисует /following)

export async function generateMetadata(props: PageProps<"/authors/[username]/followers">): Promise<Metadata> {
  const { username } = await props.params;
  return followListMetadata(username, "followers");
}

export default async function FollowersPage(props: PageProps<"/authors/[username]/followers">) {
  const { username } = await props.params;
  return <FollowListPage username={username} kind="followers" />;
}
