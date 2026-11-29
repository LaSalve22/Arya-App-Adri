import { notFound } from "next/navigation";
import ListeProjets from "@/components/projets/ListeProjets";

export default async function Page({ params }: { params: Promise<{ type: string }> }) {
  const { type } = await params;
  if (type !== "mdb" && type !== "rp") notFound();
  return <ListeProjets type={type === "mdb" ? "MDB" : "RP"} />;
}
