// Exporte les schémas d'import en JSON (lu par generate_import_templates.py).
import { IMPORT_MODULES, MODULE_ORDER } from "../src/lib/import/schemas.js";
process.stdout.write(JSON.stringify(MODULE_ORDER.map((k) => IMPORT_MODULES[k])));
