export default async function TagPage(props: PageProps<"/tags/[slug]">) {
  const { slug } = await props.params;

  return (
    <main>
      <h1>Tag: {slug}</h1>
      {/* TODO: implement */}
    </main>
  );
}
