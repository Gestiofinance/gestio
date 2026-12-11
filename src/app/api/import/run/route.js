import { NextResponse } from "next/server";
import { getImportContext, runImport } from "@/lib/import/server";
import { IMPORT_MODULES } from "@/lib/import/schemas";
import {
  parseFile, headerSignature, missingRequiredFields, MAX_FILE_SIZE, ACCEPTED_EXTENSIONS, getExtension,
} from "@/lib/import/parse";
import { notifyOwnerOfPlatformImport } from "@/lib/import/notify";

export const maxDuration = 60;

// POST /api/import/run — multipart : file (modèle Gestio rempli), module,
// orgId (équipe Gestio uniquement). Les colonnes sont reconnues d'après les
// en-têtes du modèle.
// Le fichier est relu et revalidé entièrement ici : l'aperçu du navigateur
// n'est jamais pris pour argent comptant.
export async function POST(request) {
  try {
    const form = await request.formData();
    const orgId = form.get("orgId") || undefined;
    const ctx = await getImportContext({ orgId: typeof orgId === "string" && orgId ? orgId : undefined });
    if (ctx.error) return NextResponse.json({ error: ctx.error }, { status: ctx.status });

    const moduleKey = form.get("module");
    if (!IMPORT_MODULES[moduleKey]) return NextResponse.json({ error: "Module inconnu" }, { status: 400 });

    const file = form.get("file");
    if (!file || typeof file === "string") return NextResponse.json({ error: "Aucun fichier reçu" }, { status: 400 });
    if (file.size > MAX_FILE_SIZE) return NextResponse.json({ error: "Fichier trop volumineux (5 Mo maximum)" }, { status: 400 });
    if (!ACCEPTED_EXTENSIONS.includes(getExtension(file.name))) {
      return NextResponse.json({ error: "Format non pris en charge (.xlsx, .xls ou .csv)" }, { status: 400 });
    }

    let parsed;
    try {
      parsed = parseFile(new Uint8Array(await file.arrayBuffer()), file.name, moduleKey);
    } catch (e) {
      return NextResponse.json({ error: e.message || "Fichier illisible" }, { status: 400 });
    }

    const missing = missingRequiredFields(parsed.mapping, moduleKey);
    if (missing.length) {
      return NextResponse.json({
        error: `Colonne(s) obligatoire(s) introuvable(s) : ${missing.map((c) => c.label).join(", ")}. Utilisez le modèle Gestio sans modifier les titres de colonnes.`,
      }, { status: 400 });
    }
    if (!parsed.rows.some((r) => !r.isExample)) {
      return NextResponse.json({ error: "Aucune ligne à importer (le fichier ne contient que des lignes vides ou d'exemple)" }, { status: 400 });
    }

    const columnMapping = {
      signature: headerSignature(parsed.headers),
      headers: parsed.headers,
      columns: parsed.mapping,
    };

    const result = await runImport(ctx, { moduleKey, fileName: file.name, parsed, columnMapping });

    if (ctx.platform) {
      await notifyOwnerOfPlatformImport(ctx.db, { orgId: ctx.orgId, moduleKey, fileName: file.name, result });
    }

    return NextResponse.json(result);
  } catch (e) {
    console.error("import run:", e);
    return NextResponse.json({ error: e.message || "Erreur serveur" }, { status: 500 });
  }
}
