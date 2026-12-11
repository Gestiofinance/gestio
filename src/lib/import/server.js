// Point d'entrée serveur de l'import (route handlers /api/import/*).
// Ne jamais importer ce fichier depuis un composant client.
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { resolveImportContext } from "./engine.js";

export { runImport, cancelImport, getOverview, IMPORT_ROLES } from "./engine.js";

export async function getImportContext(options = {}) {
  const supabase = await createClient();
  return resolveImportContext({ supabase, createAdmin: createAdminClient }, options);
}
