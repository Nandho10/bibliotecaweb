import { useMemo, useState } from "react";
import { doc, writeBatch } from "firebase/firestore";
import {
  ArrowRight,
  CheckCircle2,
  GitMerge,
  Hourglass,
  Layers,
  ShieldCheck,
} from "lucide-react";
import { ModalShell } from "../ui/ModalShell";
import { SlidingTabs } from "../ui/SlidingTabs";
import {
  buildMergedBookPayload,
  findDuplicatePairs,
  type DuplicatePair,
} from "../../lib/duplicateDetector";
import { db } from "../../lib/firebase";
import type { Book } from "../../types/book";

type DupTab = "safe" | "editions";

interface DuplicateMergeModalProps {
  open: boolean;
  onClose: () => void;
  allBooks: Book[];
  isSignedIn: boolean;
  onNotify: (type: "success" | "error" | "info" | "warning", title: string, desc?: string) => void;
}

export function DuplicateMergeModal({
  open,
  onClose,
  allBooks,
  isSignedIn,
  onNotify,
}: DuplicateMergeModalProps) {
  const [tab, setTab] = useState<DupTab>("safe");
  const [busyId, setBusyId] = useState<string | null>(null);

  const pairs = useMemo(() => findDuplicatePairs(allBooks), [allBooks]);
  const safePairs = useMemo(() => pairs.filter((p) => p.kind === "safe"), [pairs]);
  const editionPairs = useMemo(() => pairs.filter((p) => p.kind === "editions"), [pairs]);

  const mergePairs = async (targetPairs: DuplicatePair[], label: string) => {
    if (busyId || targetPairs.length === 0) return;
    if (!isSignedIn) {
      onNotify(
        "warning",
        "Login necessário",
        "Entre com sua conta Google de administrador para mesclar livros no Firestore."
      );
      return;
    }

    setBusyId(label);
    try {
      let batch = writeBatch(db);
      let ops = 0;
      const mergedCount = targetPairs.length;

      for (let i = 0; i < targetPairs.length; i++) {
        const pair = targetPairs[i];
        const mergedPayload = buildMergedBookPayload(pair.primary, pair.duplicate);
        batch.update(doc(db, "books", pair.primary.id), mergedPayload);
        batch.delete(doc(db, "books", pair.duplicate.id));
        ops += 2;

        if (ops >= 380 || i === targetPairs.length - 1) {
          await batch.commit();
          batch = writeBatch(db);
          ops = 0;
        }
      }

      onNotify(
        "success",
        mergedCount === 1 ? "Duplicata mesclada com sucesso" : `${mergedCount} duplicatas mescladas`,
        "Os dados da compra foram unificados preservando o Plano Herança, prioridades e diário de leitura."
      );
    } catch (err) {
      onNotify("error", "Erro ao mesclar duplicatas", (err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const activeList = tab === "safe" ? safePairs : editionPairs;

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      disableClose={Boolean(busyId)}
      maxWidthClass="max-w-3xl"
      title={
        <span className="inline-flex items-center gap-2">
          <GitMerge className="h-5 w-5 text-[var(--accent-pine)]" />
          Mesclar Livros Duplicados
        </span>
      }
      subtitle="Une registros repetidos preservando o Plano Herança, prioridades, diário de leitura e os dados da edição adquirida."
      footer={
        <>
          <span className="tabular-nums text-xs font-semibold text-[var(--ink-muted)]">
            {safePairs.length === 0
              ? "Nenhuma duplicata segura pendente"
              : `${safePairs.length} duplicata(s) segura(s) pronta(s) para unificar`}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={Boolean(busyId)}
              onClick={onClose}
              className="btn-press rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold text-[var(--ink-secondary)] cursor-pointer"
            >
              Fechar
            </button>
            <button
              type="button"
              disabled={Boolean(busyId) || safePairs.length === 0}
              onClick={() => void mergePairs(safePairs, "all_safe")}
              className="btn-press inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-pine)] px-4 py-2 text-xs font-bold text-white hover:bg-[var(--accent-pine-hover)] disabled:opacity-45 cursor-pointer"
            >
              <GitMerge className="h-3.5 w-3.5" />
              {busyId === "all_safe"
                ? "Mesclando..."
                : `Mesclar todas as seguras (${safePairs.length})`}
            </button>
          </div>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--accent-pine)]/35 bg-[var(--accent-pine-soft)] px-3.5 py-2.5 text-xs">
          <div className="flex items-center gap-2 font-semibold text-[var(--accent-pine)]">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>
              Volumes distintos (vol. I/II, parte I/II), obras homônimas de autores diferentes e edições de colecionador com ISBNs distintos ficam protegidos.
            </span>
          </div>
          {!isSignedIn && (
            <span className="font-bold text-[var(--accent-terracotta)]">
              Faça login com Google para mesclar
            </span>
          )}
        </div>

        <SlidingTabs<DupTab>
          ariaLabel="Tipo de duplicatas detectadas"
          size="sm"
          value={tab}
          onChange={setTab}
          items={[
            { value: "safe", label: `Duplicatas seguras (${safePairs.length})` },
            { value: "editions", label: `Edições múltiplas (${editionPairs.length})` },
          ]}
        />

        {tab === "editions" && editionPairs.length > 0 && (
          <div className="flex items-start gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/70 p-3 text-xs text-[var(--ink-secondary)]">
            <Layers className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-gold)]" />
            <span>
              Estes livros estão ambos marcados como <strong>Adquirido</strong> com <strong>ISBNs diferentes</strong> (edições distintas de colecionador). Eles <strong>não</strong> são incluídos no botão &ldquo;Mesclar todas&rdquo;; mescle individualmente apenas se desejar manter um único registro.
            </span>
          </div>
        )}

        <div className="thin-scroll max-h-96 space-y-3 overflow-y-auto pr-0.5">
          {activeList.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] py-10 text-center text-xs text-[var(--ink-muted)]">
              <CheckCircle2 className="h-6 w-6 text-[var(--accent-pine)]" />
              <div className="font-semibold text-[var(--ink-primary)]">
                {tab === "safe"
                  ? "Nenhuma duplicata encontrada no seu acervo!"
                  : "Nenhuma edição múltipla com ISBNs distintos detectada."}
              </div>
            </div>
          ) : (
            activeList.map((pair) => {
              const isMerging = busyId === pair.id || busyId === "all_safe";
              const mergedPreview = buildMergedBookPayload(pair.primary, pair.duplicate);
              return (
                <div
                  key={pair.id}
                  className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5 space-y-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded-full bg-[var(--accent-gold-soft)] px-2.5 py-0.5 text-[10.5px] font-bold text-[var(--accent-gold)]">
                      {pair.reasonLabel}
                    </span>
                    <button
                      type="button"
                      disabled={Boolean(busyId)}
                      onClick={() => void mergePairs([pair], pair.id)}
                      className="btn-press inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-pine)] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[var(--accent-pine-hover)] disabled:opacity-50 cursor-pointer"
                    >
                      <GitMerge className="h-3.5 w-3.5" />
                      {isMerging ? "Mesclando..." : "Mesclar este par"}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
                    {/* Duplicate (source) */}
                    <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2.5">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--accent-terracotta)]">
                        Unir dados e remover cópia
                      </div>
                      <div className="font-serif-editorial mt-0.5 text-sm font-bold text-[var(--ink-primary)]">
                        {pair.duplicate.title}
                      </div>
                      <div className="text-[11px] text-[var(--ink-muted)]">{pair.duplicate.authors}</div>
                      <div className="mt-1.5 flex flex-wrap gap-1 text-[10px]">
                        <span className="rounded-full bg-[var(--bg-subtle)] px-2 py-0.5 font-semibold">
                          {pair.duplicate.aquisicao || "Sem situação"}
                        </span>
                        {pair.duplicate.isbn && (
                          <span className="tabular-nums rounded-full bg-[var(--bg-subtle)] px-2 py-0.5">
                            ISBN {pair.duplicate.isbn}
                          </span>
                        )}
                        {pair.duplicate.pages && (
                          <span className="tabular-nums rounded-full bg-[var(--bg-subtle)] px-2 py-0.5">
                            {pair.duplicate.pages} pág.
                          </span>
                        )}
                        {pair.duplicate.selo && (
                          <span className="rounded-full bg-[var(--bg-subtle)] px-2 py-0.5">
                            {pair.duplicate.selo}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="hidden sm:flex items-center justify-center text-[var(--ink-muted)]">
                      <ArrowRight className="h-4 w-4" />
                    </div>

                    {/* Primary (kept) */}
                    <div className="rounded-lg border border-[var(--accent-pine)]/40 bg-[var(--bg-surface)] p-2.5">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--accent-pine)]">
                        Registro mantido e atualizado
                      </div>
                      <div className="font-serif-editorial mt-0.5 text-sm font-bold text-[var(--ink-primary)]">
                        {String(mergedPreview.title || pair.primary.title)}
                      </div>
                      <div className="text-[11px] text-[var(--ink-muted)]">
                        {String(mergedPreview.authors || pair.primary.authors)}
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-1 text-[10px]">
                        <span className="rounded-full bg-[var(--accent-pine-soft)] px-2 py-0.5 font-bold text-[var(--accent-pine)]">
                          {String(mergedPreview.aquisicao || "Adquirido")}
                        </span>
                        {Boolean(mergedPreview.heranca_fase) && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-[#181C20] px-2 py-0.5 font-bold text-[#F5D68B]">
                            <Hourglass className="h-2.5 w-2.5" />
                            {String(mergedPreview.heranca_fase)}
                          </span>
                        )}
                        {Boolean(mergedPreview.isbn) && (
                          <span className="tabular-nums rounded-full bg-[var(--bg-subtle)] px-2 py-0.5">
                            ISBN {String(mergedPreview.isbn)}
                          </span>
                        )}
                        {Boolean(mergedPreview.pages) && (
                          <span className="tabular-nums rounded-full bg-[var(--bg-subtle)] px-2 py-0.5">
                            {String(mergedPreview.pages)} pág.
                          </span>
                        )}
                        {(pair.primary.heranca_prioridade_compra ||
                          pair.duplicate.heranca_prioridade_compra) && (
                          <span className="tabular-nums rounded-full border border-[var(--accent-gold)]/45 bg-[var(--accent-gold-soft)] px-2 py-0.5 font-bold text-[var(--accent-gold)]">
                            #{pair.primary.heranca_prioridade_compra || pair.duplicate.heranca_prioridade_compra}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </ModalShell>
  );
}
