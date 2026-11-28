import { doc, writeBatch, serverTimestamp } from "firebase/firestore";
import { db } from "./firebase";
import { normalizeHerancaAno, isBookAcquiredInHeranca, formatCurrencyBRL } from "./bookUtils";
import { normalizeCountryName } from "../data/paises";
import type { Book } from "../types/book";

export function exportBooksCSV(books: Book[]) {
  if (!books.length) return false;
  const columns = [
    "ID", "ISBN", "Título", "Autor(es)", "Tradutor(es)",
    "País", "Ano de Publicação", "Selo", "Grupo Editorial", "Coleção",
    "Gênero Literário", "Formato", "Status", "Aquisição", "Preço Pago",
    "Ano de Compra", "Páginas Lidas", "Gênero do Autor", "Indicação",
    "Por que li?", "Como adquiri", "Mês de leitura", "Ano de leitura",
    "Releitura?", "Nota", "Páginas", "Herança Fase", "Herança Ano",
    "Herança Papel", "Herança Ordem", "Herança Livro-Tombo Motivo",
  ];

  let csv = "\uFEFF" + columns.join(";") + "\n";
  for (const b of books) {
    const row = [
      b.id, b.isbn, b.title, b.authors, b.tradutor, b.pais,
      b.ano_pub, b.selo, b.grupo, b.colecao, b.genre, b.formato,
      b.status, b.aquisicao,
      b.preco !== undefined && b.preco !== null && b.preco !== "" ? b.preco : "",
      b.ano_compra || "", b.paginas_lidas || 0, b.genero_autor,
      b.indicacao, b.porque_li, b.como_adquiri, b.mes_leitura,
      b.ano_leitura, b.releitura, b.nota, b.pages,
      b.heranca_fase || "", b.heranca_ano || "", b.heranca_papel || "",
      b.heranca_ordem || "", b.heranca_motivo || "",
    ];
    csv +=
      row
        .map((cell) => {
          if (cell === null || cell === undefined) return "";
          let s = String(cell);
          if (s.includes(";") || s.includes('"') || s.includes("\n")) {
            s = `"${s.replace(/"/g, '""')}"`;
          }
          return s;
        })
        .join(";") + "\n";
  }

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "minha_biblioteca.csv";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return true;
}

function parseFullCSV(text: string, delim: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentVal = "";
  let inQuote = false;

  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuote) {
      if (c === '"') {
        if (i + 1 < text.length && text[i + 1] === '"') {
          currentVal += '"';
          i++;
        } else {
          inQuote = false;
        }
      } else {
        currentVal += c;
      }
    } else if (c === '"') {
      inQuote = true;
    } else if (c === delim) {
      currentRow.push(currentVal);
      currentVal = "";
    } else if (c === "\r" || c === "\n") {
      if (c === "\r" && i + 1 < text.length && text[i + 1] === "\n") i++;
      currentRow.push(currentVal);
      currentVal = "";
      if (currentRow.length > 1 || (currentRow.length === 1 && currentRow[0].trim() !== "")) {
        rows.push(currentRow);
      }
      currentRow = [];
    } else {
      currentVal += c;
    }
  }
  if (currentVal || currentRow.length > 0) {
    currentRow.push(currentVal);
    if (currentRow.length > 1 || (currentRow.length === 1 && currentRow[0].trim() !== "")) {
      rows.push(currentRow);
    }
  }
  return rows;
}

export async function syncBooksFromCSVText(
  csvText: string,
  allBooks: Book[]
): Promise<number> {
  if (!csvText || !csvText.trim()) throw new Error("Conteúdo CSV vazio.");
  const delimiter = csvText.includes(";") ? ";" : ",";
  const rows = parseFullCSV(csvText.replace(/^\uFEFF/, ""), delimiter);
  if (rows.length < 2) throw new Error("O CSV deve conter cabeçalho e ao menos uma linha.");

  const headerMap: Record<string, number> = {};
  rows[0].forEach((h, idx) => {
    const clean = h.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    headerMap[clean] = idx;
  });

  const getCol = (cols: string[], keys: string[]) => {
    for (const k of keys) {
      const ck = k.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      if (headerMap[ck] !== undefined && cols[headerMap[ck]] !== undefined) {
        return String(cols[headerMap[ck]]).trim();
      }
    }
    return "";
  };

  const byId = new Map(allBooks.map((b) => [b.id, b]));
  const updates: Array<{ id: string; payload: Record<string, unknown> }> = [];

  for (let i = 1; i < rows.length; i++) {
    const cols = rows[i];
    if (cols.length < 2) continue;

    let id = getCol(cols, ["id"]);
    const isbn = getCol(cols, ["isbn"]);
    const title = getCol(cols, ["título", "titulo", "title"]);
    const authors = getCol(cols, ["autor(es)", "autores", "autor", "authors"]);
    const tradutor = getCol(cols, ["tradutor(es)", "tradutor", "tradutores"]);
    const rawPais = getCol(cols, ["país", "pais", "país de publicação da obra original", "pais de publicacao da obra original"]);
    const anoPub = getCol(cols, ["ano de publicação", "ano de publicacao", "ano"]);
    const selo = getCol(cols, ["selo"]);
    const grupo = getCol(cols, ["grupo editorial", "grupo"]);
    const colecao = getCol(cols, ["coleção", "colecao"]);
    const genre = getCol(cols, ["classificação literária", "classificacao literaria", "classificação", "classificacao", "gênero literário", "genero literario", "categoria literária", "categoria literaria", "gênero", "genero"]);
    const formato = getCol(cols, ["formato"]);
    const status = getCol(cols, ["status"]);
    const aquisicao = getCol(cols, ["aquisição", "aquisicao"]);
    const preco = getCol(cols, ["preço pago", "preco pago", "preço", "preco", "valor"]);
    const anoCompra = getCol(cols, ["ano de compra", "ano compra", "ano de aquisição", "ano aquisicao"]);
    const paginasLidas = getCol(cols, ["páginas lidas", "paginas lidas"]);
    const generoAutor = getCol(cols, ["gênero do autor", "genero do autor", "gênero d(e) autor(e)"]);
    const indicacao = getCol(cols, ["indicação", "indicacao"]);
    const porqueLi = getCol(cols, ["por que li?", "por que li", "porque li"]);
    const comoAdquiri = getCol(cols, ["como adquiri"]);
    const mesLeitura = getCol(cols, ["mês de leitura", "mes de leitura"]);
    const anoLeitura = getCol(cols, ["ano de leitura", "ano leitura"]);
    const releitura = getCol(cols, ["releitura?", "releitura"]);
    const nota = getCol(cols, ["nota"]);
    const pages = getCol(cols, ["páginas", "paginas", "pages"]);
    const herancaFase = getCol(cols, ["herança fase", "heranca fase", "fase do plano"]);
    const herancaAno = getCol(cols, ["herança ano", "heranca ano", "ano do plano"]);
    const herancaPapel = getCol(cols, ["herança papel", "heranca papel", "papel no plano"]);
    const herancaOrdem = getCol(cols, ["herança ordem", "heranca ordem", "ordem no ano"]);
    const herancaMotivo = getCol(cols, ["herança livro-tombo motivo", "heranca livro-tombo motivo", "livro-tombo", "motivo herança", "por que entrou na herança?"]);

    if (!id) {
      const match = allBooks.find(
        (b) =>
          (isbn && b.isbn === isbn) ||
          (title && b.title.trim().toLowerCase() === title.toLowerCase())
      );
      if (match) id = match.id;
    }
    if (!id) continue;

    const normPais = normalizeCountryName(rawPais) as string;
    const rawUpdate: Record<string, unknown> = {
      "Classificação literária": genre || "",
      "Categoria literária": genre || "",
      "Gênero": genre || "",
      "País": normPais || "",
      "País de publicação da obra original": normPais || "",
      "Tradutor": tradutor || "",
      "Ano de Publicação": anoPub || "",
      "Selo": selo || "",
      "Grupo editorial": grupo || "",
      "Coleção": colecao || "",
      "Formato": formato || "",
      "Status": status || "",
      "Aquisição": aquisicao || "",
      "Gênero do autor": generoAutor || "",
      "Indicação": indicacao || "",
      "Por que li?": porqueLi || "",
      "Como adquiri": comoAdquiri || "",
      "Mês de leitura": mesLeitura || "",
      "Ano de Leitura": anoLeitura || "",
      "Releitura?": releitura || "",
      "Nota": nota || "",
    };

    const payload: Record<string, unknown> = {
      pais: normPais || "",
      title: title || "Sem Título",
      authors: authors || "",
      isbn: isbn || "",
      pages: pages || "",
      status: status || "",
      genre: genre || "",
      publisher: grupo || selo || "",
      colecao: colecao || "",
      aquisicao: aquisicao || "",
      raw_data: rawUpdate,
    };

    const existing = byId.get(id);
    if (!existing || !existing.addedAt) {
      payload.addedAt = serverTimestamp();
    }
    if (preco) {
      const pParsed = parseFloat(preco.replace("R$", "").replace(/\s/g, "").replace(",", "."));
      if (!Number.isNaN(pParsed)) {
        payload.preco = pParsed;
        rawUpdate["Preço Pago"] = pParsed;
      }
    }
    if (anoCompra) {
      const aNum = parseInt(anoCompra, 10);
      payload.ano_compra = !Number.isNaN(aNum) ? aNum : anoCompra;
      rawUpdate["Ano de Compra"] = payload.ano_compra;
    }
    if (paginasLidas) {
      const plNum = parseInt(paginasLidas, 10);
      payload.paginas_lidas = !Number.isNaN(plNum) ? plNum : 0;
      rawUpdate["Páginas Lidas"] = payload.paginas_lidas;
    }
    if (herancaFase) {
      payload.heranca_fase = herancaFase;
      rawUpdate["Fase do Plano"] = herancaFase;
      rawUpdate["Herança Fase"] = herancaFase;
    }
    if (herancaAno) {
      const normAno = normalizeHerancaAno(herancaAno);
      payload.heranca_ano = normAno;
      rawUpdate["Ano do Plano"] = normAno;
      rawUpdate["Herança Ano"] = normAno;
    }
    if (herancaPapel) {
      payload.heranca_papel = herancaPapel;
      rawUpdate["Papel no Plano"] = herancaPapel;
      rawUpdate["Herança Papel"] = herancaPapel;
    }
    if (herancaOrdem) {
      payload.heranca_ordem = herancaOrdem;
      rawUpdate["Ordem no Ano"] = herancaOrdem;
      rawUpdate["Herança Ordem"] = herancaOrdem;
    }
    if (herancaMotivo) {
      payload.heranca_motivo = herancaMotivo;
      rawUpdate["Por que entrou na herança?"] = herancaMotivo;
      rawUpdate["Herança Livro-Tombo Motivo"] = herancaMotivo;
    }

    updates.push({ id, payload });
  }

  if (updates.length === 0) throw new Error("Nenhum livro válido encontrado no CSV.");

  const BATCH_SIZE = 400;
  let committed = 0;
  for (let i = 0; i < updates.length; i += BATCH_SIZE) {
    const chunk = updates.slice(i, i + BATCH_SIZE);
    const batch = writeBatch(db);
    for (const item of chunk) {
      batch.set(doc(db, "books", item.id), item.payload, { merge: true });
    }
    await batch.commit();
    committed += chunk.length;
  }
  return committed;
}

function escapeHtml(s: string): string {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function exportCatalogPDF(books: Book[]) {
  if (!books.length) return false;
  const win = window.open("", "_blank");
  if (!win) return false;

  const rowsHtml = books
    .map(
      (b, idx) => `
      <tr>
        <td style="color:#666;">${idx + 1}</td>
        <td><strong>${escapeHtml(b.title)}</strong>${b.tradutor ? `<div style="font-size:11px;color:#555;">Trad.: ${escapeHtml(b.tradutor)}</div>` : ""}</td>
        <td>${escapeHtml(b.authors)}</td>
        <td>${escapeHtml(b.selo || b.grupo)}</td>
        <td>${escapeHtml(b.genre)}</td>
        <td>${escapeHtml(b.pais)}</td>
        <td>${escapeHtml(b.formato)}</td>
        <td>${escapeHtml(b.status || b.aquisicao)}</td>
        <td style="text-align:center;">${escapeHtml(String(b.pages || ""))}</td>
        <td style="text-align:center;"><strong>${escapeHtml(b.nota)}</strong></td>
      </tr>`
    )
    .join("");

  win.document.write(`<!doctype html>
  <html lang="pt-BR"><head><meta charset="utf-8"><title>Catálogo — Minha Biblioteca</title>
  <style>
    body { font-family: Georgia, serif; color: #181c20; margin: 24px; }
    h1 { margin: 0 0 4px; font-size: 22px; }
    .meta { font-family: sans-serif; font-size: 12px; color: #5a626a; margin-bottom: 18px; }
    table { width: 100%; border-collapse: collapse; font-family: sans-serif; font-size: 11.5px; }
    th, td { border-bottom: 1px solid #ddd6c9; padding: 7px 6px; text-align: left; vertical-align: top; }
    th { background: #f6f3ec; font-weight: 700; text-transform: uppercase; font-size: 10px; letter-spacing: .5px; }
    @media print { body { margin: 12mm; } }
  </style></head><body>
    <h1>Minha Biblioteca — Catálogo Filtrado</h1>
    <div class="meta">${books.length} obra(s) · Gerado em ${new Date().toLocaleDateString("pt-BR")}</div>
    <table>
      <thead><tr><th>#</th><th>Título</th><th>Autor(es)</th><th>Editora</th><th>Classificação</th><th>País</th><th>Formato</th><th>Situação</th><th>Págs</th><th>Nota</th></tr></thead>
      <tbody>${rowsHtml}</tbody>
    </table>
    <script>window.onload = () => { setTimeout(() => window.print(), 300); };</script>
  </body></html>`);
  win.document.close();
  return true;
}

export function exportLivroTomboPDF(allBooks: Book[]) {
  const herancaBooks = allBooks
    .filter((b) => b.heranca_fase || b.heranca_ano || b.heranca_motivo)
    .sort((a, b) => {
      const mA = String(a.heranca_ano || "").match(/Ano\s+(\d+)/i);
      const mB = String(b.heranca_ano || "").match(/Ano\s+(\d+)/i);
      const yA = mA ? parseInt(mA[1], 10) : 999;
      const yB = mB ? parseInt(mB[1], 10) : 999;
      if (yA !== yB) return yA - yB;
      return (parseInt(String(a.heranca_ordem), 10) || 99) - (parseInt(String(b.heranca_ordem), 10) || 99);
    });

  if (!herancaBooks.length) return false;
  const win = window.open("", "_blank");
  if (!win) return false;

  const acquiredCount = herancaBooks.filter(isBookAcquiredInHeranca).length;
  const entriesHtml = herancaBooks
    .map((b, idx) => {
      const acquired = isBookAcquiredInHeranca(b);
      return `
      <article class="entry">
        <div class="entry-head">
          <span class="num">Nº ${String(idx + 1).padStart(3, "0")}</span>
          <span class="phase">${escapeHtml(b.heranca_fase)} · ${escapeHtml(b.heranca_ano)}</span>
          <span class="status ${acquired ? "ok" : "wish"}">${acquired ? "No Acervo" : "Planejado"}</span>
        </div>
        <h3>${escapeHtml(b.title)}</h3>
        <div class="author">${escapeHtml(b.authors)}${b.selo ? ` · ${escapeHtml(b.selo)}` : ""}${b.ano_compra ? ` · Adquirido em ${escapeHtml(String(b.ano_compra))}` : ""}${b.preco ? ` · ${escapeHtml(formatCurrencyBRL(b.preco))}` : ""}</div>
        ${b.heranca_motivo ? `<blockquote>“${escapeHtml(b.heranca_motivo)}”</blockquote>` : ""}
      </article>`;
    })
    .join("");

  win.document.write(`<!doctype html>
  <html lang="pt-BR"><head><meta charset="utf-8"><title>Livro-Tombo da Biblioteca Herança</title>
  <style>
    body { font-family: Georgia, serif; color: #181c20; margin: 32px; background: #fff; }
    header { border-bottom: 2px solid #b48428; padding-bottom: 16px; margin-bottom: 24px; }
    h1 { font-size: 26px; margin: 0 0 6px; }
    .sub { font-family: sans-serif; color: #5a626a; font-size: 13px; }
    .entry { border-bottom: 1px solid #e5dfd2; padding: 14px 0; page-break-inside: avoid; }
    .entry-head { display: flex; justify-content: space-between; font-family: sans-serif; font-size: 11px; color: #666; margin-bottom: 4px; gap: 12px; }
    .num { font-weight: 700; color: #b48428; }
    .status.ok { color: #1e5b4c; font-weight: 700; }
    .status.wish { color: #8c6d1f; }
    h3 { margin: 2px 0; font-size: 16px; }
    .author { font-family: sans-serif; font-size: 12px; color: #555; }
    blockquote { margin: 8px 0 0; padding-left: 12px; border-left: 3px solid #b48428; font-style: italic; color: #333; font-size: 13px; }
  </style></head><body>
    <header>
      <h1>Livro-Tombo — Biblioteca de Herança Familiar (2026–2061)</h1>
      <div class="sub">${acquiredCount} obra(s) adquirida(s) de ${herancaBooks.length} catalogadas no plano · Emitido em ${new Date().toLocaleDateString("pt-BR")}</div>
    </header>
    ${entriesHtml}
    <script>window.onload = () => { setTimeout(() => window.print(), 300); };</script>
  </body></html>`);
  win.document.close();
  return true;
}
