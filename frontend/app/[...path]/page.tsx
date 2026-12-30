import { notFound } from "next/navigation";
import Pages from "../../components/Pages";
export default async function Page({
  params,
}: {
  params: Promise<{ path: string[] }>;
}) {
  const { path } = await params;
  if (
    !"map planner explore destinations trips favorites dashboard hotels restaurants transport assistant admin join login register forgot-password auth profile settings privacy terms about"
      .split(" ")
      .includes(path[0])
  )
    notFound();
  return <Pages key={path.join("/")} path={path} />;
}
