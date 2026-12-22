import { redirect } from "next/navigation";
import { pageActor } from "@/server/page-auth";

export default async function Home() {
  const a = await pageActor();
  redirect(!a ? "/login" : a.role === "guardian" ? "/guardian" : "/today");
}
