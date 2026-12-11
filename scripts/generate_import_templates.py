"""Génère les modèles Excel d'import dans public/templates/ à partir de
src/lib/import/schemas.js (source unique de vérité).

Usage (depuis la racine du projet, openpyxl requis : pip install openpyxl) :
    node scripts/dump-import-schemas.mjs | python3 scripts/generate_import_templates.py

Chaque fichier contient :
  - « Instructions » : mode d'emploi et description des colonnes ;
  - « Données » : en-têtes en ligne 1 (obligatoires suffixés « * »), 2 lignes
    d'exemple (ignorées à l'import), listes déroulantes sur les colonnes à choix ;
  - « Listes » (masqué) : valeurs autorisées des listes déroulantes.
"""
import json
import sys
from datetime import datetime
from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

OUT = Path(__file__).resolve().parent.parent / "public" / "templates"
VIOLET = "5E5CE6"
TYPE_LABELS = {
    "texte": "Texte libre",
    "email": "Adresse e-mail",
    "telephone": "Téléphone (+221 ajouté si absent)",
    "date": "Date JJ/MM/AAAA",
    "heure": "Heure HH:MM",
    "montant": "Montant en FCFA",
    "pourcentage": "Pourcentage",
    "liste": "Choix dans la liste",
}
LINK_HELP = {
    "client": "Nom du client tel qu'il apparaît dans Gestio (importez d'abord vos clients).",
    "project": "Nom du projet tel qu'il apparaît dans Gestio (importez d'abord vos projets).",
    "member": "E-mail d'un membre de votre équipe Gestio.",
    "members": "E-mails de membres de votre équipe, séparés par « ; ».",
}


def header(col):
    return col["label"] + (" *" if col["required"] else "")


def build(mod):
    wb = Workbook()
    ins = wb.active
    ins.title = "Instructions"
    data = wb.create_sheet("Données")
    lists = wb.create_sheet("Listes")
    lists.sheet_state = "hidden"

    # ── Instructions
    ins["A1"] = f"Gestio — Modèle d'import : {mod['label']}"
    ins["A1"].font = Font(bold=True, size=16, color=VIOLET)
    steps = [
        "1. Remplissez l'onglet « Données », une ligne par élément, à partir de la ligne 4.",
        "2. Les colonnes marquées d'un « * » sont obligatoires.",
        "3. Les 2 lignes « Exemple » sont ignorées à l'import : vous pouvez les laisser ou les supprimer.",
        "4. Ne modifiez pas les titres de colonnes. Pour les colonnes à choix, utilisez la liste déroulante.",
        "5. Dans Gestio : Paramètres → Base de données → Importer un fichier.",
        "Ordre conseillé : Clients, Projets, Tâches, Planning, Comptabilité.",
    ]
    for i, s in enumerate(steps, start=3):
        ins.cell(row=i, column=1, value=s)
    r = len(steps) + 4
    for j, h in enumerate(["Colonne", "Obligatoire", "Format", "Valeurs possibles / aide"], start=1):
        c = ins.cell(row=r, column=j, value=h)
        c.font = Font(bold=True, color="FFFFFF")
        c.fill = PatternFill("solid", fgColor=VIOLET)
    for col in mod["columns"]:
        r += 1
        help_txt = ", ".join(o["label"] for o in col.get("options", [])) or LINK_HELP.get(col.get("link"), "")
        ins.cell(row=r, column=1, value=col["label"])
        ins.cell(row=r, column=2, value="Oui" if col["required"] else "Non")
        ins.cell(row=r, column=3, value=TYPE_LABELS[col["type"]])
        ins.cell(row=r, column=4, value=help_txt)
    for letter, w in zip("ABCD", (30, 12, 32, 80)):
        ins.column_dimensions[letter].width = w

    # ── Données
    for j, col in enumerate(mod["columns"], start=1):
        c = data.cell(row=1, column=j, value=header(col))
        c.font = Font(bold=True, color="FFFFFF")
        c.fill = PatternFill("solid", fgColor=VIOLET if col["required"] else "8B5CF6")
        c.alignment = Alignment(vertical="center")
        data.column_dimensions[get_column_letter(j)].width = max(16, len(header(col)) + 4)
    data.freeze_panes = "A2"
    for i, ex in enumerate(mod["examples"], start=2):
        for j, col in enumerate(mod["columns"], start=1):
            v = ex.get(col["field"], "")
            if v and col["type"] == "date":
                v = datetime.strptime(v, "%d/%m/%Y")
            cell = data.cell(row=i, column=j, value=v if v != "" else None)
            cell.font = Font(italic=True, color="94A3B8")
            if col["type"] == "date":
                cell.number_format = "DD/MM/YYYY"
    for j, col in enumerate(mod["columns"], start=1):
        letter = get_column_letter(j)
        if col["type"] == "date":
            for row in range(4, 1001):
                data[f"{letter}{row}"].number_format = "DD/MM/YYYY"
        if col["type"] in ("telephone", "texte"):
            for row in range(4, 1001):
                data[f"{letter}{row}"].number_format = "@"

    # ── Listes + validations
    li = 0
    for j, col in enumerate(mod["columns"], start=1):
        if col["type"] != "liste":
            continue
        li += 1
        letter = get_column_letter(li)
        lists.cell(row=1, column=li, value=col["label"])
        for k, opt in enumerate(col["options"], start=2):
            lists.cell(row=k, column=li, value=opt["label"])
        end = len(col["options"]) + 1
        dv = DataValidation(type="list", formula1=f"=Listes!${letter}$2:${letter}${end}", allow_blank=True)
        dv.error = "Choisissez une valeur dans la liste."
        dv.errorTitle = "Valeur non autorisée"
        dv.showErrorMessage = True
        data.add_data_validation(dv)
        dv.add(f"{get_column_letter(j)}2:{get_column_letter(j)}1000")

    wb.active = 0
    OUT.mkdir(parents=True, exist_ok=True)
    wb.save(OUT / mod["templateFile"])
    print("✓", mod["templateFile"])


for m in json.load(sys.stdin):
    build(m)
