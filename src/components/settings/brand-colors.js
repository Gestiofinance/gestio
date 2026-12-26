"use client";

import { useState } from "react";
import { Check, Plus, X } from "lucide-react";

export const DEFAULT_BRAND_COLOR = "#5E5CE6";

const PRESETS = ["#5E5CE6", "#2563eb", "#0891b2", "#059669", "#d97706", "#dc2626", "#7c3aed", "#db2777", "#0f172a"];

const SLOTS = [
  { key: "primary", field: "brand_color", label: "Principale", hint: "En-têtes de tableaux, totaux" },
  { key: "secondary", field: "brand_color_secondary", label: "Secondaire", hint: "Barre d'accent, titre, badges", optional: true },
  { key: "tertiary", field: "brand_color_tertiary", label: "Tertiaire", hint: "Notes, intitulés", optional: true },
];

// Charte graphique : 1 couleur obligatoire, 2 facultatives. `colors` =
// { primary, secondary, tertiary } (null = non utilisée) ; onChange(field, value)
// enregistre la colonne organizations correspondante.
export function BrandColorsPicker({ colors, onChange }) {
  const [active, setActive] = useState("primary");

  const setSlot = (slot, value) => onChange(slot.field, slot.key, value);
  const activeSlot = SLOTS.find((s) => s.key === active) || SLOTS[0];
  const used = SLOTS.filter((s) => colors[s.key]);

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        Ajoutez jusqu&apos;à 3 couleurs de votre charte graphique. Elles seront appliquées sur les en-têtes, tableaux et accents de vos documents PDF.
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {SLOTS.map((slot, i) => {
          const value = colors[slot.key];
          // Une couleur facultative n'est proposée que si la précédente existe.
          const available = !slot.optional || colors[SLOTS[i - 1].key];
          if (!value) {
            return (
              <button
                key={slot.key}
                type="button"
                disabled={!available}
                onClick={() => { setSlot(slot, colors.primary || DEFAULT_BRAND_COLOR); setActive(slot.key); }}
                className="flex items-center justify-center gap-2 rounded-[14px] border-2 border-dashed border-slate-200 p-4 text-sm text-slate-500 hover:border-primary-300 hover:text-primary-500 disabled:opacity-40 disabled:hover:border-slate-200 disabled:hover:text-slate-500 transition-colors"
              >
                <Plus className="w-4 h-4" /> Ajouter la couleur {slot.label.toLowerCase()}
              </button>
            );
          }
          const isActive = active === slot.key;
          return (
            <div
              key={slot.key}
              onClick={() => setActive(slot.key)}
              className={`relative flex items-center gap-3 rounded-[14px] border-2 p-3 cursor-pointer transition-colors ${isActive ? "border-primary-500 bg-primary-50/40" : "border-slate-200 hover:border-slate-300"}`}
            >
              <label className="relative w-11 h-11 rounded-xl shadow-inner cursor-pointer flex-shrink-0" style={{ backgroundColor: value }} title="Choisir une couleur personnalisée">
                <input
                  type="color"
                  value={value}
                  onChange={(e) => setSlot(slot, e.target.value)}
                  onFocus={() => setActive(slot.key)}
                  className="absolute inset-0 opacity-0 cursor-pointer"
                />
              </label>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground">{slot.label}{slot.optional && <span className="font-normal text-muted"> · facultative</span>}</p>
                <p className="text-xs font-mono text-muted uppercase">{value}</p>
                <p className="text-[11px] text-muted truncate">{slot.hint}</p>
              </div>
              {slot.optional && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSlot(slot, null);
                    // Retirer la secondaire retire aussi la tertiaire.
                    if (slot.key === "secondary" && colors.tertiary) setSlot(SLOTS[2], null);
                    setActive("primary");
                  }}
                  className="absolute top-2 right-2 p-1 rounded-lg text-slate-400 hover:bg-danger-50 hover:text-danger-500"
                  title="Retirer cette couleur"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          );
        })}
      </div>

      <div>
        <p className="text-xs text-muted mb-2">Couleurs rapides pour la couleur <strong className="text-foreground">{activeSlot.label.toLowerCase()}</strong> :</p>
        <div className="flex gap-3 flex-wrap">
          {PRESETS.map((color) => {
            const selected = colors[active]?.toLowerCase() === color.toLowerCase();
            return (
              <button
                key={color}
                type="button"
                onClick={() => setSlot(activeSlot, color)}
                className={`w-9 h-9 rounded-full transition-all ${selected ? "ring-2 ring-offset-2 ring-primary-500 scale-110" : "hover:scale-105"}`}
                style={{ backgroundColor: color }}
              >
                {selected && <Check className="w-4 h-4 text-white mx-auto" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Aperçu d'un en-tête de document avec les couleurs choisies */}
      <div className="rounded-[14px] border border-slate-100 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-sm font-bold" style={{ color: colors.secondary || colors.primary }}>FACTURE</span>
          <span className="text-[10px] font-semibold text-white px-2 py-0.5 rounded-full" style={{ backgroundColor: colors.secondary || colors.primary }}>ACOMPTE</span>
        </div>
        <div className="h-1.5 rounded-full" style={{ backgroundColor: colors.secondary || colors.primary }} />
        <div className="h-7 rounded-md" style={{ backgroundColor: colors.primary }} />
        <div className="flex items-center gap-2">
          <div className="w-1 h-6 rounded" style={{ backgroundColor: colors.tertiary || colors.secondary || colors.primary }} />
          <span className="text-xs font-semibold uppercase" style={{ color: colors.tertiary || colors.secondary || colors.primary }}>Notes</span>
          <span className="ml-auto flex gap-1">
            {used.map((s) => <span key={s.key} className="w-4 h-4 rounded-full border border-white shadow" style={{ backgroundColor: colors[s.key] }} />)}
          </span>
        </div>
      </div>
    </div>
  );
}
