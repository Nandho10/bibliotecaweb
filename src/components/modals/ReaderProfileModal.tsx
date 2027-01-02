import { useEffect, useState } from "react";
import { Plus, Save, ShieldAlert, Trash2, User } from "lucide-react";
import { ModalShell } from "../ui/ModalShell";
import {
  getTodayISO,
  STANDARD_MATURITY_ALERTS,
  TRAIL_LEVELS,
} from "../../lib/readingTrailEngine";
import type { ReaderProfile, ReadingTrailConfig } from "../../types/book";

interface ReaderProfileModalProps {
  open: boolean;
  onClose: () => void;
  config: ReadingTrailConfig;
  onSaveConfig: (next: ReadingTrailConfig) => Promise<void>;
  onNotify: (type: "success" | "error" | "info" | "warning", title: string, desc?: string) => void;
}

export function ReaderProfileModal({
  open,
  onClose,
  config,
  onSaveConfig,
  onNotify,
}: ReaderProfileModalProps) {
  const [selectedId, setSelectedId] = useState(config.activeProfileId);
  const [name, setName] = useState("");
  const [nivelAtual, setNivelAtual] = useState(1);
  const [paginasPorDia, setPaginasPorDia] = useState(15);
  const [dataInicio, setDataInicio] = useState(getTodayISO());
  const [idade, setIdade] = useState("");
  const [alertMode, setAlertMode] = useState<"alerta" | "bloquear">("alerta");
  const [blockedAlerts, setBlockedAlerts] = useState<string[]>([]);
  const [onlyOwnedInStage, setOnlyOwnedInStage] = useState(true);
  const [saving, setSaving] = useState(false);

  const currentProfile =
    config.profiles.find((p) => p.id === selectedId) || config.profiles[0];

  useEffect(() => {
    if (!open) return;
    setSelectedId(config.activeProfileId);
  }, [open, config.activeProfileId]);

  useEffect(() => {
    if (!currentProfile) return;
    setName(currentProfile.name);
    setNivelAtual(currentProfile.nivelAtual);
    setPaginasPorDia(currentProfile.paginasPorDia);
    setDataInicio(currentProfile.dataInicio || getTodayISO());
    setIdade(currentProfile.idade !== null && currentProfile.idade !== undefined ? String(currentProfile.idade) : "");
    setAlertMode(currentProfile.alertMode || "alerta");
    setBlockedAlerts(currentProfile.blockedAlerts || []);
    setOnlyOwnedInStage(currentProfile.onlyOwnedInStage ?? true);
  }, [currentProfile]);

  const toggleAlert = (alertName: string) => {
    setBlockedAlerts((prev) =>
      prev.includes(alertName) ? prev.filter((a) => a !== alertName) : [...prev, alertName]
    );
  };

  const handleSaveProfile = async () => {
    if (!currentProfile) return;
    const cleanName = name.trim();
    if (!cleanName) {
      onNotify("warning", "Informe o nome do leitor");
      return;
    }
    const parsedAge = idade.trim() ? parseInt(idade, 10) : null;
    const validAge = parsedAge !== null && !Number.isNaN(parsedAge) && parsedAge > 0 ? parsedAge : null;

    const updatedProfiles = config.profiles.map((p) =>
      p.id === currentProfile.id
        ? {
            ...p,
            name: cleanName,
            nivelAtual: Math.max(1, Math.min(6, nivelAtual)),
            paginasPorDia: Math.max(1, Math.min(500, paginasPorDia || 15)),
            dataInicio: dataInicio || getTodayISO(),
            idade: validAge,
            alertMode,
            blockedAlerts,
            onlyOwnedInStage,
          }
        : p
    );

    setSaving(true);
    try {
      await onSaveConfig({
        ...config,
        activeProfileId: currentProfile.id,
        profiles: updatedProfiles,
      });
      onNotify("success", `Perfil "${cleanName}" salvo`);
      onClose();
    } catch (err) {
      onNotify("error", "Erro ao salvar perfil", (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleCreateProfile = async () => {
    const newId = `leitor_${Date.now().toString(36)}`;
    const newProfile: ReaderProfile = {
      id: newId,
      name: config.profiles.length === 1 ? "Meu Filho" : `Leitor ${config.profiles.length + 1}`,
      isPrimary: false,
      nivelAtual: 1,
      paginasPorDia: 10,
      dataInicio: getTodayISO(),
      idade: 11,
      alertMode: "bloquear",
      blockedAlerts: ["Violência", "Sexo", "Suicídio", "Terror intenso", "Drogas", "Linguagem explícita"],
      onlyOwnedInStage: true,
      activeStage: null,
      completedStages: [],
      profileBookStates: {},
    };
    const nextConfig: ReadingTrailConfig = {
      ...config,
      activeProfileId: newId,
      profiles: [...config.profiles, newProfile],
    };
    setSaving(true);
    try {
      await onSaveConfig(nextConfig);
      setSelectedId(newId);
      onNotify(
        "success",
        `Perfil "${newProfile.name}" criado`,
        "Ele tem trilha, progresso e proteção de maturidade independentes."
      );
    } catch (err) {
      onNotify("error", "Erro ao criar perfil", (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProfile = async (profileId: string) => {
    const target = config.profiles.find((p) => p.id === profileId);
    if (!target || target.isPrimary) return;
    const remaining = config.profiles.filter((p) => p.id !== profileId);
    const nextActive = remaining[0]?.id || "principal";
    setSaving(true);
    try {
      await onSaveConfig({
        ...config,
        activeProfileId: nextActive,
        profiles: remaining,
      });
      setSelectedId(nextActive);
      onNotify("info", `Perfil "${target.name}" removido`);
    } catch (err) {
      onNotify("error", "Erro ao remover perfil", (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    "h-9 w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--ink-primary)] focus:border-[var(--accent-gold)] focus:outline-none";

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      maxWidthClass="max-w-2xl"
      title="Perfis de Leitor da Trilha"
      subtitle="Cada leitor tem seu próprio nível, ritmo diário, idade, proteção de conteúdo e etapa ativa"
      footer={
        <>
          <div>
            {currentProfile && !currentProfile.isPrimary && (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleDeleteProfile(currentProfile.id)}
                className="btn-press inline-flex items-center gap-1.5 rounded-xl border border-[var(--accent-terracotta)]/40 bg-[var(--accent-terracotta-soft)] px-3.5 py-2 text-xs font-bold text-[var(--accent-terracotta)] hover:bg-[var(--accent-terracotta)] hover:text-white cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Excluir perfil
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="btn-press rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold text-[var(--ink-secondary)] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSaveProfile()}
              className="btn-press inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-pine)] px-5 py-2 text-xs font-bold text-white hover:bg-[var(--accent-pine-hover)] disabled:opacity-50 cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? "Salvando..." : "Salvar perfil"}
            </button>
          </div>
        </>
      }
    >
      <div className="space-y-4">
        {/* Profile switcher pills */}
        <div className="flex flex-wrap items-center gap-2">
          {config.profiles.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setSelectedId(p.id)}
              className={`btn-press inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold cursor-pointer ${
                p.id === selectedId
                  ? "border-[var(--accent-pine)] bg-[var(--accent-pine)] text-white"
                  : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--ink-primary)] hover:border-[var(--border-strong)]"
              }`}
            >
              <User className="h-3.5 w-3.5" />
              <span>{p.name}</span>
              <span className="opacity-75">· Nv.{p.nivelAtual}</span>
            </button>
          ))}
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleCreateProfile()}
            className="btn-press inline-flex items-center gap-1 rounded-full border border-dashed border-[var(--border-strong)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-secondary)] hover:border-[var(--accent-gold)] hover:text-[var(--ink-primary)] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Novo leitor
          </button>
        </div>

        {currentProfile && (
          <div className="space-y-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4">
            <div className="text-[11px] text-[var(--ink-muted)]">
              {currentProfile.isPrimary
                ? "Perfil principal: o status (Lido, Lendo, Abandonado) e as notas S–E sincronizam diretamente com o seu acervo."
                : "Perfil secundário: as leituras e notas deste leitor ficam isoladas no perfil, sem alterar o status dos seus livros no acervo principal."}
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                  Nome do leitor
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                  Idade (opcional)
                </label>
                <input
                  type="number"
                  min={4}
                  max={120}
                  value={idade}
                  onChange={(e) => {
                    setIdade(e.target.value);
                    const n = parseInt(e.target.value, 10);
                    if (!Number.isNaN(n) && n > 0 && n < 16) {
                      setAlertMode("bloquear");
                    }
                  }}
                  placeholder="Ex: 11 (ou vazio para adulto)"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                  Nível Atual (1–6)
                </label>
                <select
                  value={nivelAtual}
                  onChange={(e) => setNivelAtual(parseInt(e.target.value, 10))}
                  className={inputClass}
                >
                  {TRAIL_LEVELS.map((lvl) => (
                    <option key={lvl.level} value={lvl.level}>
                      {lvl.label} ({lvl.pointsRange})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                    Páginas / dia
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={300}
                    value={paginasPorDia}
                    onChange={(e) => setPaginasPorDia(parseInt(e.target.value, 10) || 15)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--ink-secondary)]">
                    Início da trilha
                  </label>
                  <input
                    type="date"
                    value={dataInicio}
                    onChange={(e) => setDataInicio(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs font-medium text-[var(--ink-secondary)] cursor-pointer">
              <input
                type="checkbox"
                checked={onlyOwnedInStage}
                onChange={(e) => setOnlyOwnedInStage(e.target.checked)}
                className="h-4 w-4 accent-[var(--accent-pine)]"
              />
              <span>Montar a etapa atual priorizando apenas livros já adquiridos (em casa)</span>
            </label>

            {/* Maturity filter */}
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--ink-primary)]">
                  <ShieldAlert className="h-4 w-4 text-[var(--accent-terracotta)]" />
                  Alertas de Maturidade de Conteúdo
                </div>
                <select
                  value={alertMode}
                  onChange={(e) => setAlertMode(e.target.value as "alerta" | "bloquear")}
                  className="h-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 text-xs font-semibold text-[var(--ink-primary)]"
                >
                  <option value="alerta">Apenas exibir selo de alerta</option>
                  <option value="bloquear">Bloquear obras da trilha</option>
                </select>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {STANDARD_MATURITY_ALERTS.map((a) => {
                  const active = blockedAlerts.includes(a);
                  return (
                    <button
                      key={a}
                      type="button"
                      onClick={() => toggleAlert(a)}
                      className={`btn-press rounded-full border px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                        active
                          ? "border-[var(--accent-terracotta)] bg-[var(--accent-terracotta-soft)] text-[var(--accent-terracotta)]"
                          : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--ink-secondary)]"
                      }`}
                    >
                      {active ? `✓ ${a}` : a}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </ModalShell>
  );
}
