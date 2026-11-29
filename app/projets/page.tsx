import { redirect } from "next/navigation";

// Ancienne adresse de la liste des projets : les projets sont désormais séparés en MDB et RP.
export default function Projets() {
  redirect("/projets/mdb");
}
