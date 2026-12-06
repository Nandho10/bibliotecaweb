import { useMemo, useState } from "react";
import { collection, doc, serverTimestamp, writeBatch } from "firebase/firestore";
import {
  ArrowRight,
  CheckCircle2,
  ListOrdered,
  PlusCircle,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { ModalShell } from "../ui/ModalShell";
import { SlidingTabs } from "../ui/SlidingTabs";
import {
  computePrioritySyncPlan,
  TOP_100_PRIORITIES,
} from "../../data/top100Priorities";
import { db } from "../../lib/firebase";
import type { Book } from "../../types/book";

type PreviewTab = "changes" | "create" | "update" | "clear" | "all100";

interface PrioritySyncModalProps {
  open: boolean;
  onClose: () => void;
  allBooks: Book[];
  isSignedIn: boolean;
  onNotify: (type: "success" | "error" | "info" | "warning", title: string, desc?: string) => void;
}

export function PrioritySyncModal({
  open,
  onClose,
  allBooks,
  isSignedIn,
  onNotify,
}: PrioritySyncModalProps) {
  const [tab, setTab] = useState<PreviewTab>("changes");
  const [running, setRunning] = useState(false);
  const [pct, setPct] = useState(0);

  const plan = useMemo(() => computePrioritySyncPlan(allBooks), [allBooks]);

  const handleApply = async () => {
    if (running) return;
    if (!isSignedIn) {
      onNotify(
        "warning",
        "Login necessário",
        "Entre com sua conta Google de administrador para atualizar as prioridades no Firestore."
      );
      return;
    }
    if (plan.totalOps === 0) {
      onNotify("info", "Tudo já está sincronizado", "As 100 prioridades já estão atualizadas sem duplicidades.");
      return;
    }

    setRunning(true);
    setPct(0);

    type Op =
      | { kind: "create"; item: (typeof plan.toCreate)[number] }
      | { kind: "update"; entry: (typeof plan.toUpdate)[number] }
      | { kind: "clear"; entry: (typeof plan.toClear)[number] };

    const ops: Op[] = [
      ...plan.toCreate.map((item) => ({ kind: "create" as const, item })),
      ...plan.toUpdate.map((entry) => ({ kind: "update" as const, entry })),
      ...plan.toClear.map((entry) => ({ kind: "clear" as const, entry })),
    ];

    try {
      let batch = writeBatch(db);
      let inBatch = 0;

      for (let i = 0; i < ops.length; i++) {
        const op = ops[i];

        if (op.kind === "create") {
          const { item } = op;
          const meta = item.newBookMeta;
          const ref = doc(collection(db, "books"));
          batch.set(ref, {
            title: item.titulo,
            isbn: "",
            pais: meta?.pais || "",
            authors: item.autor,
            genre: meta?.genre || "",
            publisher: "",
            colecao: "",
            pages: "",
            cover_url: "",
            status: "Aguardando",
            aquisicao: "Desejo",
            preco: "",
            ano_compra: "",
            nota: "",
            synopsis: "",
            heranca_fase: "",
            heranca_ano: "",
            heranca_papel: "",
            heranca_ordem: "",
            heranca_motivo: "",
            heranca_capadura: false,
            heranca_costurado: false,
            heranca_papelalcalino: false,
            heranca_traducao: false,
            heranca_dica_personalizada: "",
            heranca_prioridade_personalizada: item.prioridade,
            heranca_editoras_personalizadas: "",
            raw_data: {
              Status: "Aguardando",
              Aquisição: "Desejo",
              Formato: "Brochura",
              País: meta?.pais || "",
              "País de publicação da obra original": meta?.pais || "",
              "Classificação literária": meta?.genre || "",
              "Categoria literária": meta?.genre || "",
              Gênero: meta?.genre || "",
              "Gênero do autor": meta?.genero_autor || "",
              "Prioridade na Fila de Compra": item.prioridade,
            },
            addedAt: serverTimestamp(),
          });
        } else if (op.kind === "update") {
          const { entry } = op;
          const patch: Record<string, unknown> = {
            heranca_prioridade_personalizada: entry.newPriority,
            "raw_data.Prioridade na Fila de Compra": entry.newPriority,
            "raw_data.Prioridade Personalizada": "",
            "raw_data.heranca_prioridade_personalizada": "",
          };
          if (entry.fixAuthorTo) {
            patch.authors = entry.fixAuthorTo;
          }
          batch.update(doc(db, "books", entry.book.id), patch);
        } else {
          const { entry } = op;
          batch.update(doc(db, "books", entry.book.id), {
            heranca_prioridade_personalizada: "",
            "raw_data.Prioridade na Fila de Compra": "",
            "raw_data.Prioridade Personalizada": "",
            "raw_data.heranca_prioridade_personalizada": "",
          });
        }

        inBatch++;
        if (inBatch >= 400 || i === ops.length - 1) {
          await batch.commit();
          setPct(Math.round(((i + 1) / ops.length) * 100));
          batch = writeBatch(db);
          inBatch = 0;
        }
      }

      onNotify(
        "success",
        "100 Prioridades atualizadas com sucesso",
        `${plan.toCreate.length} criados nos Desejos · ${plan.toUpdate.length} prioridades atualizadas · ${plan.toClear.length} antigas removidas.`
      );
      onClose();
    } catch (err) {
      onNotify("error", "Erro ao aplicar prioridades", (err as Error).message);
    } finally {
      setRunning(false);
    }
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      disableClose={running}
      maxWidthClass="max-w-3xl"
      title={
        <span className="inline-flex items-center gap-2">
          <ListOrdered className="h-5 w-5 text-[var(--accent-gold)]" />
          Atualizar Prioridades de Compra (Top 100)
        </span>
      }
      subtitle="Sincroniza sua planilha de 100 prioridades com o Firestore sem duplicar títulos nem repetir números."
      footer={
        <>
          <span className="tabular-nums text-xs font-semibold text-[var(--ink-muted)]">
            {plan.totalOps === 0
              ? "Tudo sincronizado · nenhuma operação pendente"
              : `${plan.totalOps} operação(ões) em lote atômico`}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={running}
              onClick={onClose}
              className="btn-press rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2 text-xs font-semibold text-[var(--ink-secondary)] cursor-pointer"
            >
              Fechar
            </button>
            <button
              type="button"
              disabled={running || plan.totalOps === 0}
              onClick={() => void handleApply()}
              className="btn-press inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-gold)] px-4 py-2 text-xs font-bold text-[#181C20] hover:bg-[var(--accent-gold-hover)] disabled:opacity-45 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${running ? "animate-spin" : ""}`} />
              {running ? `Aplicando (${pct}%)...` : "Aplicar no Firestore"}
            </button>
          </div>
        </>
      }
    >
      <div className="space-y-4">
        {/* KPI Strip */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3">
            <div className="text-[11px] font-semibold text-[var(--ink-muted)]">Novos nos Desejos</div>
            <div className="font-serif-editorial tabular-nums mt-0.5 text-xl font-bold text-[var(--accent-pine)]">
              +{plan.toCreate.length}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3">
            <div className="text-[11px] font-semibold text-[var(--ink-muted)]">Prioridades a atualizar</div>
            <div className="font-serif-editorial tabular-nums mt-0.5 text-xl font-bold text-[var(--accent-gold)]">
              {plan.toUpdate.length}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3">
            <div className="text-[11px] font-semibold text-[var(--ink-muted)]">Antigas a limpar</div>
            <div className="font-serif-editorial tabular-nums mt-0.5 text-xl font-bold text-[var(--accent-terracotta)]">
              {plan.toClear.length}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3">
            <div className="text-[11px] font-semibold text-[var(--ink-muted)]">Já sincronizados</div>
            <div className="font-serif-editorial tabular-nums mt-0.5 text-xl font-bold text-[var(--ink-primary)]">
              {plan.alreadySynced.length}
            </div>
          </div>
        </div>

        {/* Integrity Audit Banner */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--accent-pine)]/35 bg-[var(--accent-pine-soft)] px-3.5 py-2.5 text-xs">
          <div className="flex items-center gap-2 font-semibold text-[var(--accent-pine)]">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>
              Auditoria pós-sincronização: {plan.audit.uniquePrioritiesAfterSync}/{plan.audit.targetCount}{" "}
              prioridades únicas (#1–#100) · 0 títulos duplicados · {plan.audit.duplicatePrioritiesAfterSync}{" "}
              prioridades duplicadas.
            </span>
          </div>
          {!isSignedIn && (
            <span className="font-bold text-[var(--accent-terracotta)]">
              Faça login com Google para aplicar
            </span>
          )}
        </div>

        {/* Preview Tabs */}
        <div className="overflow-x-auto pb-1">
          <SlidingTabs<PreviewTab>
            ariaLabel="Prévia das alterações de prioridade"
            size="sm"
            value={tab}
            onChange={setTab}
            items={[
              { value: "changes", label: `Resumo (${plan.totalOps})` },
              { value: "create", label: `Novos (${plan.toCreate.length})` },
              { value: "update", label: `Atualizar (${plan.toUpdate.length})` },
              { value: "clear", label: `Limpar antigas (${plan.toClear.length})` },
              { value: "all100", label: "Lista 1–100" },
            ]}
          />
        </div>

        {/* Tab Contents */}
        <div className="thin-scroll max-h-80 overflow-y-auto rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] divide-y divide-[var(--border-hairline)] text-xs">
          {tab === "changes" && (
            <>
              {plan.totalOps === 0 ? (
                <div className="flex items-center justify-center gap-2 py-10 font-semibold text-[var(--accent-pine)]">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Todas as 100 prioridades já estão perfeitamente sincronizadas no Firestore.</span>
                </div>
              ) : (
                <>
                  {plan.toCreate.map((item) => (
                    <div key={`c_${item.prioridade}`} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                      <div className="flex min-w-0 items-center gap-2">
                        <PlusCircle className="h-3.5 w-3.5 shrink-0 text-[var(--accent-pine)]" />
                        <div className="min-w-0">
                          <div className="truncate font-bold text-[var(--ink-primary)]">{item.titulo}</div>
                          <div className="truncate text-[11px] text-[var(--ink-muted)]">{item.autor} · será criado nos Desejos</div>
                        </div>
                      </div>
                      <span className="tabular-nums shrink-0 rounded-full bg-[var(--accent-pine-soft)] px-2.5 py-0.5 font-bold text-[var(--accent-pine)]">
                        Novo #{item.prioridade}
                      </span>
                    </div>
                  ))}
                  {plan.toClear.map((entry) => (
                    <div key={`x_${entry.book.id}`} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                      <div className="flex min-w-0 items-center gap-2">
                        <Trash2 className="h-3.5 w-3.5 shrink-0 text-[var(--accent-terracotta)]" />
                        <div className="min-w-0">
                          <div className="truncate font-semibold text-[var(--ink-primary)]">{entry.book.title}</div>
                          <div className="truncate text-[11px] text-[var(--ink-muted)]">
                            {entry.book.authors} · fora do Top 100 (dica editorial mantida)
                          </div>
                        </div>
                      </div>
                      <span className="tabular-nums shrink-0 rounded-full bg-[var(--accent-terracotta-soft)] px-2.5 py-0.5 font-bold text-[var(--accent-terracotta)]">
                        #{entry.oldPriority ?? "?"} → removida
                      </span>
                    </div>
                  ))}
                  {plan.toUpdate.map((entry) => (
                    <div key={`u_${entry.book.id}`} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-[var(--ink-primary)]">
                          {entry.book.title}
                          {entry.book.title.toLowerCase() !== entry.item.titulo.toLowerCase() && (
                            <span className="ml-1.5 text-[11px] font-normal text-[var(--ink-muted)]">
                              (planilha: {entry.item.titulo})
                            </span>
                          )}
                        </div>
                        <div className="truncate text-[11px] text-[var(--ink-muted)]">
                          {entry.fixAuthorTo ? `${entry.book.authors} → ${entry.fixAuthorTo}` : entry.book.authors}
                          {entry.book.aquisicao ? ` · ${entry.book.aquisicao}` : ""}
                        </div>
                      </div>
                      <span className="tabular-nums inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--accent-gold)]/40 bg-[var(--accent-gold-soft)] px-2.5 py-0.5 font-bold text-[var(--accent-gold)]">
                        <span>{entry.oldPriority ? `#${entry.oldPriority}` : "sem #"}</span>
                        <ArrowRight className="h-3 w-3" />
                        <span>#{entry.newPriority}</span>
                      </span>
                    </div>
                  ))}
                </>
              )}
            </>
          )}

          {tab === "create" &&
            (plan.toCreate.length === 0 ? (
              <div className="py-8 text-center text-[var(--ink-muted)]">Nenhum livro novo para criar.</div>
            ) : (
              plan.toCreate.map((item) => (
                <div key={item.prioridade} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                  <div className="min-w-0">
                    <div className="truncate font-bold text-[var(--ink-primary)]">{item.titulo}</div>
                    <div className="truncate text-[11px] text-[var(--ink-muted)]">
                      {item.autor}
                      {item.newBookMeta ? ` · ${item.newBookMeta.pais} · ${item.newBookMeta.genre}` : ""}
                    </div>
                  </div>
                  <span className="tabular-nums shrink-0 rounded-full bg-[var(--accent-pine-soft)] px-2.5 py-0.5 font-bold text-[var(--accent-pine)]">
                    #{item.prioridade}
                  </span>
                </div>
              ))
            ))}

          {tab === "update" &&
            (plan.toUpdate.length === 0 ? (
              <div className="py-8 text-center text-[var(--ink-muted)]">Nenhuma prioridade pendente de atualização.</div>
            ) : (
              plan.toUpdate.map((entry) => (
                <div key={entry.book.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-[var(--ink-primary)]">{entry.book.title}</div>
                    <div className="truncate text-[11px] text-[var(--ink-muted)]">
                      {entry.fixAuthorTo ? `${entry.book.authors} → ${entry.fixAuthorTo}` : entry.book.authors}
                      {entry.book.aquisicao ? ` · ${entry.book.aquisicao}` : ""}
                    </div>
                  </div>
                  <span className="tabular-nums inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--accent-gold)]/40 bg-[var(--accent-gold-soft)] px-2.5 py-0.5 font-bold text-[var(--accent-gold)]">
                    <span>{entry.oldPriority ? `#${entry.oldPriority}` : "sem #"}</span>
                    <ArrowRight className="h-3 w-3" />
                    <span>#{entry.newPriority}</span>
                  </span>
                </div>
              ))
            ))}

          {tab === "clear" &&
            (plan.toClear.length === 0 ? (
              <div className="py-8 text-center text-[var(--ink-muted)]">Nenhuma prioridade antiga fora do Top 100 para limpar.</div>
            ) : (
              plan.toClear.map((entry) => (
                <div key={entry.book.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-[var(--ink-primary)]">{entry.book.title}</div>
                    <div className="truncate text-[11px] text-[var(--ink-muted)]">
                      {entry.book.authors} · {entry.book.aquisicao || "Sem situação"}
                    </div>
                  </div>
                  <span className="tabular-nums shrink-0 rounded-full bg-[var(--accent-terracotta-soft)] px-2.5 py-0.5 font-bold text-[var(--accent-terracotta)]">
                    #{entry.oldPriority ?? "?"} → removida
                  </span>
                </div>
              ))
            ))}

          {tab === "all100" &&
            TOP_100_PRIORITIES.map((item) => {
              const created = plan.toCreate.some((c) => c.prioridade === item.prioridade);
              const updated = plan.toUpdate.find((u) => u.item.prioridade === item.prioridade);
              const synced = plan.alreadySynced.find((s) => s.item.prioridade === item.prioridade);
              const matchedBook = updated?.book || synced?.book;
              return (
                <div key={item.prioridade} className="flex items-center justify-between gap-3 px-3.5 py-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="tabular-nums flex h-6 w-7 shrink-0 items-center justify-center rounded-md bg-[var(--bg-subtle)] text-[11px] font-bold text-[var(--ink-primary)]">
                      #{item.prioridade}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-[var(--ink-primary)]">{item.titulo}</div>
                      <div className="truncate text-[11px] text-[var(--ink-muted)]">
                        {item.autor}
                        {matchedBook && matchedBook.title.toLowerCase() !== item.titulo.toLowerCase()
                          ? ` → vínculo: ${matchedBook.title}`
                          : ""}
                      </div>
                    </div>
                  </div>
                  {created ? (
                    <span className="shrink-0 rounded-full bg-[var(--accent-pine-soft)] px-2 py-0.5 text-[10.5px] font-bold text-[var(--accent-pine)]">
                      Novo
                    </span>
                  ) : matchedBook?.aquisicao === "Adquirido" ? (
                    <span className="shrink-0 rounded-full bg-[var(--bg-subtle)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--ink-secondary)]">
                      Adquirido
                    </span>
                  ) : (
                    <span className="shrink-0 rounded-full bg-[var(--accent-gold-soft)] px-2 py-0.5 text-[10.5px] font-bold text-[var(--accent-gold)]">
                      Desejo
                    </span>
                  )}
                </div>
              );
            })}
        </div>
      </div>
    </ModalShell>
  );
}
