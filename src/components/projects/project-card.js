"use client";

import { useEffect, useRef, useState } from "react";
import { formatCurrency, formatShortDate } from "@/lib/utils";
import { MoreVertical, Pencil, Trash2, Eye, Calendar, User, Wallet } from "lucide-react";

// Carte « post-it » d'un projet, même style que les cartes de la page Tâches.

const PALETTE = {
  yellow: { bg: "#FFFBEB", pin: "#F59E0B" },
  blue:   { bg: "#EFF6FF", pin: "#3B82F6" },
  green:  { bg: "#F0FDF4", pin: "#22C55E" },
  pink:   { bg: "#FFF1F2", pin: "#F43F5E" },
  purple: { bg: "#F5F3FF", pin: "#8B5CF6" },
  orange: { bg: "#FFF7ED", pin: "#F97316" },
  gray:   { bg: "#F8FAFC", pin: "#94A3B8" },
};

const STATUS_COLOR = { a_demarrer: "blue", en_cours: "yellow", en_pause: "orange", termine: "green", annule: "gray" };
const STATUS_LABEL = { a_demarrer: "À démarrer", en_cours: "En cours", en_pause: "En pause", termine: "Terminé", annule: "Annulé" };
const STATUS_BADGE = {
  a_demarrer: "bg-blue-100 text-blue-700", en_cours: "bg-amber-100 text-amber-800", en_pause: "bg-orange-100 text-orange-700",
  termine: "bg-emerald-100 text-emerald-700", annule: "bg-slate-100 text-slate-500",
};

const num = (v) => Number(v) || 0;

export function ProjectCard({ project, clientName, onOpen, onEdit, onDelete }) {
  const p = PALETTE[STATUS_COLOR[project.status] || "purple"];
  const [menu, setMenu] = useState(false);
  const ref = useRef(null);
  const budget = num(project.budget);
  const deposit = num(project.deposit_amount);
  const muted = project.status === "annule";

  useEffect(() => {
    if (!menu) return;
    function close(e) { if (ref.current && !ref.current.contains(e.target)) setMenu(false); }
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [menu]);

  return (
    <div className="relative pt-4">
      {/* Épingle */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-6 h-6 rounded-full z-10 shadow-lg border-[3px] border-white" style={{ backgroundColor: p.pin }} />

      <div
        className="relative rounded-2xl px-5 pt-5 pb-5 shadow-sm hover:shadow-lg transition-all duration-200 cursor-pointer group overflow-hidden min-h-[230px] flex flex-col"
        style={{ backgroundColor: p.bg }}
        onClick={() => onOpen(project)}
      >
        {/* Menu ··· */}
        <div ref={ref} className="absolute top-3 right-3" onClick={(e) => e.stopPropagation()}>
          <button className="p-1.5 rounded-lg opacity-100 sm:opacity-0 sm:group-hover:opacity-100 hover:bg-black/10 transition-all" onClick={() => setMenu((v) => !v)}>
            <MoreVertical className="w-4 h-4 text-slate-400" />
          </button>
          {menu && (
            <div className="absolute right-0 top-8 bg-white rounded-xl shadow-xl border border-slate-100 py-1 w-36 z-50">
              <button className="flex items-center gap-2 w-full px-3 py-2 text-xs text-slate-700 hover:bg-slate-50" onClick={() => { onOpen(project); setMenu(false); }}>
                <Eye className="w-3.5 h-3.5" /> Aperçu
              </button>
              <button className="flex items-center gap-2 w-full px-3 py-2 text-xs text-slate-700 hover:bg-slate-50" onClick={() => { onEdit(project); setMenu(false); }}>
                <Pencil className="w-3.5 h-3.5" /> Modifier
              </button>
              <button className="flex items-center gap-2 w-full px-3 py-2 text-xs text-red-600 hover:bg-red-50" onClick={() => { onDelete(project); setMenu(false); }}>
                <Trash2 className="w-3.5 h-3.5" /> Supprimer
              </button>
            </div>
          )}
        </div>

        {/* Titre + client */}
        <h3 className="font-bold text-slate-800 text-sm leading-snug pr-7" style={{ opacity: muted ? 0.55 : 1 }}>{project.name}</h3>
        <div className="flex items-center gap-2 mt-2">
          <User className="w-3.5 h-3.5 shrink-0" style={{ color: p.pin }} />
          <span className="text-xs text-slate-600 font-medium truncate">{clientName}</span>
        </div>

        {project.description && (
          <p className="text-xs text-slate-500 mt-3 line-clamp-3 leading-relaxed">{project.description}</p>
        )}

        <div className="flex-1" />

        {/* Budget, acompte, reliquat */}
        {budget > 0 && (
          <div className="mt-4 rounded-xl bg-white/70 px-3 py-2.5 space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 text-slate-500"><Wallet className="w-3.5 h-3.5" style={{ color: p.pin }} /> Budget</span>
              <span className="font-bold text-slate-800">{formatCurrency(budget)}</span>
            </div>
            {deposit > 0 && (
              <>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500">Acompte reçu</span>
                  <span className="font-semibold text-emerald-600">{formatCurrency(deposit)}</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500">Reliquat</span>
                  <span className="font-semibold text-amber-600">{formatCurrency(Math.max(budget - deposit, 0))}</span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden mt-1">
                  <div className="h-full rounded-full" style={{ width: `${Math.min(100, (deposit / budget) * 100)}%`, backgroundColor: p.pin }} />
                </div>
              </>
            )}
          </div>
        )}

        {/* Dates */}
        {(project.start_date || project.due_date) && (
          <div className="flex items-center gap-2 mt-3">
            <Calendar className="w-3.5 h-3.5 shrink-0" style={{ color: p.pin }} />
            <span className="text-xs text-slate-600">
              {project.start_date ? formatShortDate(project.start_date) : "—"}
              {project.due_date ? ` → ${formatShortDate(project.due_date)}` : ""}
            </span>
          </div>
        )}

        {/* Statut */}
        <div className="flex items-center gap-2 mt-4">
          <span className={`text-xs px-3 py-1 rounded-full font-semibold ${STATUS_BADGE[project.status] || STATUS_BADGE.a_demarrer}`}>
            {STATUS_LABEL[project.status] || project.status}
          </span>
        </div>
      </div>
    </div>
  );
}
