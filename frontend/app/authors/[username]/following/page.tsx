import type { Metadata } from "next";
import { FollowListPage, followListMetadata } from "@/components/authors/FollowListPage";

// На кого подписан автор. Вся логика — в общем FollowListPage (он же рисует /followers)

export async function generateMetadata(props: PageProps<"/authors/[username]/following">): Promise<Metadata> {
  const { username } = await props.params;
  return followListMetadata(username, "following");
}

export default async function FollowingPage(props: PageProps<"/authors/[username]/following">) {
  const { username } = await props.params;
  return <FollowListPage username={username} kind="following" />;
}
