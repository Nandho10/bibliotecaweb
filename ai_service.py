import json
import os
import re
from typing import Any, Dict, List, Tuple

from google import genai

DEFAULT_GEMINI_MODEL = "gemini-4-hydrogen"

DEFAULT_LITERARY_CLASSIFICATIONS: List[str] = [
    "Romance",
    "Contos & Novelas",
    "Crônica",
    "Poesia (Lírico)",
    "Épico & Epopeia",
    "Teatro & Drama (Tragédia/Comédia)",
    "Filosofia & Pensamento",
    "Ensaio & Crítica",
    "Literatura Fantástica",
    "Literatura de Ficção Científica",
    "Literatura de Terror / Gótica",
    "Literatura Policial / de Mistério",
    "Literatura Histórica",
    "Literatura Regionalista",
    "Literatura de Viagem",
    "Literatura Engajada (de Combate)",
    "Literatura Didática / Moralizante (Fábulas)",
    "Literatura Confessional / Autoficção",
    "Literatura de Testemunho",
    "Literatura Infantojuvenil",
    "Literatura Marginal / Periférica",
    "Biografia & Memórias",
    "Acadêmico & Ciências Humanas",
    "Mitologia & Folclore",
]

PLACEHOLDER_VALUES = {
    "",
    "n/a",
    "na",
    "none",
    "null",
    "desconhecido",
    "desconhecida",
    "não informado",
    "nao informado",
    "não encontrado",
    "nao encontrado",
    "não disponível",
    "nao disponivel",
    "sem informação",
    "sem informacao",
    "não aplicável",
    "nao aplicavel",
    "não se aplica",
    "nao se aplica",
    "-",
}


def get_gemini_api_key() -> str:
    return (
        os.environ.get("GEMINI_API_KEY")
        or os.environ.get("GOOGLE_API_KEY")
        or ""
    ).strip()


def get_gemini_model() -> str:
    return (os.environ.get("GEMINI_MODEL") or DEFAULT_GEMINI_MODEL).strip() or DEFAULT_GEMINI_MODEL


def is_ai_configured() -> bool:
    return bool(get_gemini_api_key())


def _clean_string(val: Any) -> str:
    if val is None:
        return ""
    s = str(val).strip()
    if s.lower() in PLACEHOLDER_VALUES:
        return ""
    return s


def _build_schema(allowed_genres: List[str]) -> Dict[str, Any]:
    genre_prop: Dict[str, Any] = {
        "type": "string",
        "description": (
            "Escolha EXATAMENTE uma classificação literária da lista permitida "
            "que melhor representa a obra."
        ),
    }
    if allowed_genres:
        genre_prop["enum"] = allowed_genres + [""]

    return {
        "type": "object",
        "properties": {
            "title": {
                "type": "string",
                "description": "Título completo da obra (em português se edição brasileira, ou original).",
            },
            "authors": {
                "type": "string",
                "description": (
                    "Somente o(s) autor(es) originais da obra, separados por vírgula. "
                    "NUNCA inclua tradutores, organizadores, ilustradores ou prefaciadores aqui."
                ),
            },
            "tradutor": {
                "type": "string",
                "description": (
                    "Nome do(s) tradutor(es) da edição brasileira, separados por vírgula. "
                    "Deixe vazio ('') APENAS se a obra foi escrita originalmente em língua portuguesa. "
                    "Para obras estrangeiras, priorize o tradutor exato do ISBN/editora; caso não haja "
                    "confirmação exata do ISBN, preencha com o tradutor mais provável/conhecido daquela "
                    "editora ou da edição brasileira de referência para que o usuário valide."
                ),
            },
            "pais": {
                "type": "string",
                "description": (
                    "País de origem do autor ou da publicação original da obra, em português "
                    "(ex: 'Brasil', 'Estados Unidos', 'Reino Unido', 'França', 'Rússia', 'Japão', 'Alemanha')."
                ),
            },
            "ano_pub": {
                "type": "string",
                "description": (
                    "Ano de publicação de 4 dígitos desta edição (ou da edição brasileira de referência "
                    "mais provável se o ISBN não especificar)."
                ),
            },
            "selo": {
                "type": "string",
                "description": "Editora ou selo editorial desta edição (ex: 'Companhia das Letras', 'Penguin-Companhia', 'Editora 34', 'Aleph').",
            },
            "grupo": {
                "type": "string",
                "description": (
                    "Grupo editorial principal ao qual o selo pertence (ex: 'Companhia das Letras', "
                    "'Grupo Record', 'HarperCollins Brasil', ou o próprio nome da editora se independente)."
                ),
            },
            "colecao": {
                "type": "string",
                "description": "Nome da coleção editorial se aplicável (ex: 'Clássicos Zahar'), ou 'Nenhuma' se não fizer parte de coleção.",
            },
            "pages": {
                "type": "integer",
                "description": "Número exato ou estimado de páginas desta edição brasileira (0 apenas se completamente impossível estimar).",
            },
            "genre": genre_prop,
            "genero_autor": {
                "type": "string",
                "description": "Gênero do(a) autor(a) principal: 'Masculino', 'Feminino' ou 'Misto' (se coautores de gêneros distintos).",
            },
            "formato": {
                "type": "string",
                "description": "Formato mais provável da edição ('Brochura', 'Capa Dura', 'E-book', 'Box Brochura', 'Box Capa Dura').",
            },
            "synopsis": {
                "type": "string",
                "description": (
                    "Sinopse editorial fiel, clara e envolvente em português do Brasil "
                    "(1 a 2 parágrafos, sem grandes spoilers)."
                ),
            },
            "notes": {
                "type": "string",
                "description": (
                    "Nota curta em português indicando o que foi confirmado e, se algum campo "
                    "(como tradutor, páginas ou ano) foi preenchido por estimativa/edição de referência, "
                    "avisar de forma breve para o usuário conferir."
                ),
            },
        },
        "required": [
            "title",
            "authors",
            "tradutor",
            "pais",
            "ano_pub",
            "selo",
            "grupo",
            "colecao",
            "pages",
            "genre",
            "genero_autor",
            "formato",
            "synopsis",
            "notes",
        ],
    }


def _extract_json_from_text(raw_text: str) -> Dict[str, Any]:
    text = (raw_text or "").strip()
    if not text:
        raise ValueError("A IA retornou uma resposta vazia.")

    fence_match = re.search(r"```(?:json)?\s*(\{.*?\})\s*```", text, flags=re.DOTALL | re.IGNORECASE)
    if fence_match:
        text = fence_match.group(1).strip()

    try:
        data = json.loads(text)
    except json.JSONDecodeError:
        start = text.find("{")
        end = text.rfind("}")
        if start != -1 and end != -1 and end > start:
            data = json.loads(text[start : end + 1])
        else:
            raise

    if not isinstance(data, dict):
        raise ValueError("A resposta da IA não está no formato de objeto JSON esperado.")
    return data


def _extract_sources(interaction: Any) -> List[Dict[str, str]]:
    sources: List[Dict[str, str]] = []
    seen_urls = set()

    steps = getattr(interaction, "steps", None) or []
    for step in steps:
        step_type = getattr(step, "type", None)
        if step_type != "model_output":
            continue
        contents = getattr(step, "content", None) or []
        for part in contents:
            annotations = getattr(part, "annotations", None) or []
            for ann in annotations:
                ann_type = getattr(ann, "type", None)
                url = getattr(ann, "url", None)
                title = getattr(ann, "title", None) or url
                if ann_type == "url_citation" and url and url not in seen_urls:
                    seen_urls.add(url)
                    sources.append({"title": str(title), "url": str(url)})
                    if len(sources) >= 5:
                        return sources
    return sources


def _match_allowed_genre(genre_val: str, allowed_genres: List[str]) -> str:
    clean = _clean_string(genre_val)
    if not clean:
        return ""
    if not allowed_genres:
        return clean

    by_lower = {g.lower(): g for g in allowed_genres}
    if clean.lower() in by_lower:
        return by_lower[clean.lower()]

    for g in allowed_genres:
        if clean.lower() in g.lower() or g.lower() in clean.lower():
            return g
    return clean


def _sanitize_fields(raw_data: Dict[str, Any], allowed_genres: List[str]) -> Tuple[Dict[str, Any], str]:
    ano_raw = _clean_string(raw_data.get("ano_pub"))
    ano_match = re.search(r"\b(1[4-9]\d{2}|20\d{2}|2100)\b", ano_raw)
    ano_pub = ano_match.group(1) if ano_match else ""

    pages_val: Any = ""
    raw_pages = raw_data.get("pages")
    if isinstance(raw_pages, (int, float)) and int(raw_pages) > 0:
        pages_val = int(raw_pages)
    elif isinstance(raw_pages, str):
        m = re.search(r"\d+", raw_pages)
        if m and int(m.group(0)) > 0:
            pages_val = int(m.group(0))

    genero_autor = _clean_string(raw_data.get("genero_autor"))
    g_lower = genero_autor.lower()
    if g_lower in {"masculino", "homem", "male", "m"}:
        genero_autor = "Masculino"
    elif g_lower in {"feminino", "mulher", "female", "f"}:
        genero_autor = "Feminino"
    elif g_lower in {"misto", "coletivo", "coletivo / misto", "ambos", "vários", "varios"}:
        genero_autor = "Misto"

    formato = _clean_string(raw_data.get("formato"))
    f_lower = formato.lower()
    if "capa dura" in f_lower and "box" in f_lower:
        formato = "Box Capa Dura"
    elif "box" in f_lower:
        formato = "Box Brochura"
    elif "capa dura" in f_lower or "hardcover" in f_lower:
        formato = "Capa Dura"
    elif "e-book" in f_lower or "ebook" in f_lower or "digital" in f_lower or "kindle" in f_lower:
        formato = "E-book"
    elif "brochura" in f_lower or "paperback" in f_lower or "capa comum" in f_lower:
        formato = "Brochura"

    fields: Dict[str, Any] = {
        "title": _clean_string(raw_data.get("title")),
        "authors": _clean_string(raw_data.get("authors")),
        "tradutor": _clean_string(raw_data.get("tradutor")),
        "pais": _clean_string(raw_data.get("pais")),
        "ano_pub": ano_pub,
        "selo": _clean_string(raw_data.get("selo")),
        "grupo": _clean_string(raw_data.get("grupo")),
        "colecao": _clean_string(raw_data.get("colecao")),
        "pages": pages_val,
        "genre": _match_allowed_genre(raw_data.get("genre", ""), allowed_genres),
        "genero_autor": genero_autor,
        "formato": formato,
        "synopsis": _clean_string(raw_data.get("synopsis")),
    }
    notes = _clean_string(raw_data.get("notes"))
    return fields, notes


def enrich_book_metadata(payload: Dict[str, Any]) -> Dict[str, Any]:
    api_key = get_gemini_api_key()
    if not api_key:
        raise RuntimeError(
            "Chave GEMINI_API_KEY não configurada no servidor. "
            "Configure a variável de ambiente GEMINI_API_KEY na Vercel (ou no arquivo .env local)."
        )

    isbn = _clean_string(payload.get("isbn"))
    title = _clean_string(payload.get("title"))
    authors = _clean_string(payload.get("authors"))

    if not isbn and not title:
        raise ValueError("Informe ao menos o ISBN ou o Título do livro para consultar a IA.")

    raw_allowed = payload.get("allowed_genres")
    if isinstance(raw_allowed, list) and raw_allowed:
        allowed_genres = [str(g).strip() for g in raw_allowed if str(g).strip()]
    else:
        allowed_genres = list(DEFAULT_LITERARY_CLASSIFICATIONS)

    current_fields = {
        "isbn": isbn,
        "title": title,
        "authors": authors,
        "tradutor": _clean_string(payload.get("tradutor")),
        "pais": _clean_string(payload.get("pais")),
        "ano_pub": _clean_string(payload.get("ano_pub")),
        "selo": _clean_string(payload.get("selo")),
        "grupo": _clean_string(payload.get("grupo")),
        "colecao": _clean_string(payload.get("colecao")),
        "pages": _clean_string(payload.get("pages")),
        "genre": _clean_string(payload.get("genre")),
        "genero_autor": _clean_string(payload.get("genero_autor")),
        "formato": _clean_string(payload.get("formato")),
        "synopsis": _clean_string(payload.get("synopsis")),
    }

    api_raw = payload.get("api_raw")
    api_context_str = ""
    if isinstance(api_raw, dict) and api_raw:
        try:
            api_context_str = json.dumps(api_raw, ensure_ascii=False)[:3500]
        except Exception:
            api_context_str = ""

    system_instruction = (
        "Você é um bibliotecário e catalogador editorial especialista em literatura brasileira e universal. "
        "Sua tarefa é preencher o máximo possível dos metadados bibliográficos de um livro em português do Brasil, "
        "para que o usuário possa revisar e validar os dados no formulário.\n"
        "REGRAS IMPORTANTES:\n"
        "1. Use a busca na web (Google Search) para localizar a ficha técnica da edição brasileira (Amazon Brasil, "
        "Skoob, CBL, site da editora, Estante Virtual, etc.), buscando pelo ISBN, título, autor e editora/selo.\n"
        "2. TRADUTOR ('tradutor'):\n"
        "   - Separe claramente 'authors' (somente o autor original da obra) de 'tradutor' (somente o tradutor).\n"
        "   - Se a obra foi escrita originalmente em língua portuguesa (Brasil, Portugal, Angola, Moçambique etc.), "
        "retorne 'tradutor' como string vazia ''.\n"
        "   - Se a obra for estrangeira (traduzida para o português), SEMPRE preencha 'tradutor' com o tradutor "
        "da edição brasileira encontrada pelo ISBN/editora. Se o ISBN específico não trouxer confirmação absoluta, "
        "forneça o tradutor mais provável/conhecido daquela editora ou da tradução brasileira de referência da obra "
        "(o usuário prefere receber a melhor sugestão preenchida para conferir e validar do que o campo vazio) "
        "e mencione brevemente em 'notes' que o campo foi sugerido para conferência.\n"
        "3. PAÍS ('pais'): informe o país de origem do autor / da obra original em português (ex.: 'Reino Unido' "
        "para Agatha Christie ou Tolkien, mesmo em edição brasileira; 'Brasil' para Machado de Assis).\n"
        "4. CLASSIFICAÇÃO LITERÁRIA ('genre'): escolha EXATAMENTE uma opção da lista permitida fornecida.\n"
        "5. SINOPSE ('synopsis'): escreva uma sinopse editorial fiel, rica e envolvente em português do Brasil "
        "(1 a 2 parágrafos, sem spoilers do final).\n"
        "6. GÊNERO DO AUTOR ('genero_autor'): informe 'Masculino', 'Feminino' ou 'Misto'.\n"
        "7. MELHOR ESTIMATIVA PARA VALIDAÇÃO: para os demais campos (selo, grupo, coleção, ano_pub, pages, formato), "
        "busque o dado exato primeiro; se houver incerteza sobre a edição específica, preencha com a melhor estimativa "
        "baseada na edição brasileira principal e avise brevemente no campo 'notes' quais dados são estimados."
    )

    user_prompt_parts = [
        "Complete e valide os dados bibliográficos do livro abaixo. "
        "O usuário prefere receber os campos preenchidos com a melhor informação/sugestão disponível para depois validar.\n",
        f"Dados atuais do formulário:\n{json.dumps(current_fields, ensure_ascii=False, indent=2)}\n",
        "Lista permitida de Classificações Literárias (campo 'genre'):\n"
        + "\n".join(f"- {g}" for g in allowed_genres),
    ]
    if api_context_str:
        user_prompt_parts.append(
            f"\nDados brutos retornados pelas APIs públicas (BrasilAPI / Google Books / OpenLibrary) para conferência:\n{api_context_str}"
        )

    user_prompt = "\n".join(user_prompt_parts)
    schema = _build_schema(allowed_genres)
    model = get_gemini_model()

    client = genai.Client(api_key=api_key)
    used_search = False
    sources: List[Dict[str, str]] = []
    fallback_note = ""

    # Tentativa 1: Chamada única combinando Google Search + saída JSON estruturada
    try:
        interaction = client.interactions.create(
            model=model,
            system_instruction=system_instruction,
            input=user_prompt,
            tools=[{"type": "google_search"}],
            response_format={
                "type": "text",
                "mime_type": "application/json",
                "schema": schema,
            },
            store=False,
        )
        used_search = True
        sources = _extract_sources(interaction)
        output_text = getattr(interaction, "output_text", None) or ""
    except Exception:
        # Tentativa 2 (2 etapas): preserva o Google Search em uma etapa de pesquisa
        # e converte o resultado pesquisado para o JSON estruturado na etapa seguinte.
        try:
            search_query_prompt = (
                f"Pesquise na web a ficha técnica completa da edição brasileira do livro:\n"
                f"- ISBN: {isbn or 'não informado'}\n"
                f"- Título: {title or 'não informado'}\n"
                f"- Autor(es): {authors or 'não informado'}\n"
                f"- Editora/Selo: {current_fields['selo'] or current_fields['grupo'] or 'não informado'}\n\n"
                "Traga especialmente: nome do(s) tradutor(es) no Brasil (se obra estrangeira), autor original, "
                "país de origem do autor, editora/selo, grupo editorial, coleção, ano de publicação, número de páginas, "
                "formato e um resumo/sinopse em português."
            )
            search_interaction = client.interactions.create(
                model=model,
                input=search_query_prompt,
                tools=[{"type": "google_search"}],
                store=False,
            )
            used_search = True
            sources = _extract_sources(search_interaction)
            research_text = getattr(search_interaction, "output_text", None) or ""

            structured_prompt = (
                f"{user_prompt}\n\n"
                f"Resultado da pesquisa na web (use como fonte principal para preencher os campos):\n{research_text}"
            )
            structured_interaction = client.interactions.create(
                model=model,
                system_instruction=system_instruction,
                input=structured_prompt,
                response_format={
                    "type": "text",
                    "mime_type": "application/json",
                    "schema": schema,
                },
                store=False,
            )
            output_text = getattr(structured_interaction, "output_text", None) or ""
        except Exception:
            # Tentativa 3: fallback direto pelo conhecimento do modelo com schema JSON
            interaction = client.interactions.create(
                model=model,
                system_instruction=system_instruction,
                input=user_prompt,
                response_format={
                    "type": "text",
                    "mime_type": "application/json",
                    "schema": schema,
                },
                store=False,
            )
            output_text = getattr(interaction, "output_text", None) or ""
            fallback_note = "Preenchido com base no conhecimento do modelo (sugestões para sua conferência)."

    parsed = _extract_json_from_text(output_text)
    fields, notes = _sanitize_fields(parsed, allowed_genres)

    if fallback_note:
        notes = f"{notes} {fallback_note}".strip() if notes else fallback_note

    return {
        "ok": True,
        "model": model,
        "used_search": used_search,
        "fields": fields,
        "sources": sources,
        "notes": notes,
    }
