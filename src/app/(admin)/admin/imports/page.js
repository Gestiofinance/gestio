import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AdminImports } from "./admin-imports";

// Vérification côté serveur (en plus du contrôle client du layout admin) :
// seuls les administrateurs de la plateforme accèdent à cette page.
export default async function AdminImportsPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  if (user.app_metadata?.is_super_admin !== true) redirect("/dashboard");
  return <AdminImports />;
}
