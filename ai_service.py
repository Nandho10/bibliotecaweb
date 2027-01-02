import json
import logging
import os
import re
import time
import urllib.request
from typing import Any, Dict, List, Optional, Tuple

from google import genai
from google.genai import types

logger = logging.getLogger(__name__)

DEFAULT_GEMINI_MODEL = "gemini-helium"
FALLBACK_GEMINI_MODELS: Tuple[str, ...] = (
    "gemini-helium",
    "gemini-4-hydrogen",
    "gemini-3.8-flash",
    "gemini-3.5-flash-lite",
    "gemini-3.1-flash-lite",
)

PER_CALL_TIMEOUT_MS = 22_000
SCAN_CALL_TIMEOUT_MS = 28_000
OVERALL_BUDGET_SECONDS = 48.0
SEARCH_COOLDOWN_SECONDS = 600.0
BRASILAPI_TIMEOUT_SECONDS = 2.5
MAX_SCAN_IMAGE_B64_CHARS = 4_200_000

# Warm-instance cooldown when Google Search grounding returns 429/403 on a key
# whose non-search calls succeed (e.g., Gemini API Free Tier).
_SEARCH_DISABLED_UNTIL: float = 0.0


class AiServiceError(Exception):
    """Structured error raised when Gemini enrichment cannot complete."""

    def __init__(
        self,
        message: str,
        *,
        code: str = "AI_ERROR",
        http_status: int = 502,
    ) -> None:
        super().__init__(message)
        self.code = code
        self.http_status = http_status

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


def get_candidate_models() -> List[str]:
    primary = get_gemini_model()
    extra_raw = (os.environ.get("GEMINI_FALLBACK_MODELS") or "").strip()
    extras = (
        [m.strip() for m in extra_raw.split(",") if m.strip()]
        if extra_raw
        else list(FALLBACK_GEMINI_MODELS)
    )
    ordered: List[str] = []
    for m in [primary, *extras]:
        if m and m not in ordered:
            ordered.append(m)
    return ordered


def is_search_env_disabled() -> bool:
    val = (os.environ.get("GEMINI_DISABLE_SEARCH") or "").strip().lower()
    return val in {"1", "true", "yes", "on"}


def is_ai_configured() -> bool:
    return bool(get_gemini_api_key())


def _thinking_level_for_model(model: str) -> Optional[str]:
    m = model.lower()
    if not m.startswith("gemini-"):
        return None
    if "flash-lite" in m or m.startswith("gemini-3.6"):
        return "minimal"
    return "low"


def _generation_config_for_model(model: str) -> Optional[Dict[str, Any]]:
    level = _thinking_level_for_model(model)
    if level:
        return {"thinking_level": level}
    return None


def _get_error_status(err: Exception) -> Optional[int]:
    for attr in ("status_code", "code"):
        val = getattr(err, attr, None)
        if isinstance(val, int) and 100 <= val <= 599:
            return val
    resp = getattr(err, "response", None)
    if resp is not None:
        sc = getattr(resp, "status_code", None)
        if isinstance(sc, int) and 100 <= sc <= 599:
            return sc
    msg = str(err)
    m = re.search(r"\b(400|401|403|404|408|429|500|502|503|504)\b", msg)
    if m:
        return int(m.group(1))
    return None


def _is_quota_error(err: Exception, status: Optional[int]) -> bool:
    if status == 429:
        return True
    lower = str(err).lower()
    return (
        "resource_exhausted" in lower
        or "too many requests" in lower
        or "too_many_requests" in lower
        or "quota" in lower
    )


def _is_auth_error(err: Exception, status: Optional[int]) -> bool:
    if status == 401:
        return True
    lower = str(err).lower()
    return (
        "api key not valid" in lower
        or "api_key_invalid" in lower
        or "unauthenticated" in lower
        or "invalid api key" in lower
    )


def _is_timeout_error(err: Exception, status: Optional[int]) -> bool:
    if status in (408, 504):
        return True
    name = type(err).__name__.lower()
    lower = str(err).lower()
    return "timeout" in name or "timed out" in lower or "timeout" in lower


def _is_unavailable_error(err: Exception, status: Optional[int]) -> bool:
    if status in (500, 502, 503, 504):
        return True
    lower = str(err).lower()
    return (
        "service unavailable" in lower
        or "unavailable" in lower
        or "overloaded" in lower
        or "high demand" in lower
    )


def _fetch_brasilapi_isbn(isbn: str) -> Optional[Dict[str, Any]]:
    clean = re.sub(r"[^0-9X]", "", isbn.upper())
    if len(clean) not in (10, 13):
        return None
    req = urllib.request.Request(
        f"https://brasilapi.com.br/api/isbn/v1/{clean}",
        headers={"User-Agent": "bibliotecaweb/2.0", "Accept": "application/json"},
    )
    try:
        with urllib.request.urlopen(req, timeout=BRASILAPI_TIMEOUT_SECONDS) as resp:
            if resp.status != 200:
                return None
            data = json.loads(resp.read().decode("utf-8", errors="replace"))
            return data if isinstance(data, dict) else None
    except Exception:
        return None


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
    if not (isinstance(api_raw, dict) and api_raw) and isbn:
        fetched_br = _fetch_brasilapi_isbn(isbn)
        if fetched_br:
            api_raw = {"brasilapi": fetched_br}

    if isinstance(api_raw, dict) and api_raw:
        try:
            api_context_str = json.dumps(api_raw, ensure_ascii=False)[:3500]
        except Exception:
            api_context_str = ""

    def _build_system_instruction(with_search: bool) -> str:
        rule_1 = (
            "1. Use a busca na web (Google Search) para localizar a ficha técnica da edição brasileira (Amazon Brasil, "
            "Skoob, CBL, site da editora, Estante Virtual, etc.), buscando pelo ISBN, título, autor e editora/selo.\n"
            if with_search
            else "1. Utilize seu conhecimento bibliográfico e os dados fornecidos do formulário e APIs públicas para "
            "completar com precisão a ficha técnica da edição brasileira.\n"
        )
        return (
            "Você é um bibliotecário e catalogador editorial especialista em literatura brasileira e universal. "
            "Sua tarefa é preencher o máximo possível dos metadados bibliográficos de um livro em português do Brasil, "
            "para que o usuário possa revisar e validar os dados no formulário.\n"
            "REGRAS IMPORTANTES:\n"
            + rule_1
            + "2. TRADUTOR ('tradutor'):\n"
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
    candidate_models = get_candidate_models()
    primary_model = candidate_models[0]

    # Fail fast on 429/503 (attempts=1) so we control fallbacks immediately instead
    # of stalling 120s+ per call inside SDK retries and hitting Vercel's 300s timeout.
    client = genai.Client(
        api_key=api_key,
        http_options=types.HttpOptions(
            timeout=PER_CALL_TIMEOUT_MS,
            retry_options=types.HttpRetryOptions(attempts=1),
        ),
    )

    global _SEARCH_DISABLED_UNTIL
    now = time.monotonic()
    deadline = now + OVERALL_BUDGET_SECONDS

    used_search = False
    used_model = primary_model
    sources: List[Dict[str, str]] = []
    fallback_note = ""
    parsed: Optional[Dict[str, Any]] = None
    search_quota_blocked = False
    primary_overloaded = False
    error_statuses: List[Optional[int]] = []
    last_error: Optional[Exception] = None

    def _create_interaction(
        model_name: str,
        prompt_text: str,
        *,
        sys_inst: Optional[str] = None,
        with_search: bool = False,
        with_schema: bool = True,
    ) -> Any:
        kwargs: Dict[str, Any] = {
            "model": model_name,
            "input": prompt_text,
            "store": False,
        }
        if sys_inst:
            kwargs["system_instruction"] = sys_inst
        if with_search:
            kwargs["tools"] = [{"type": "google_search"}]
        if with_schema:
            kwargs["response_format"] = {
                "type": "text",
                "mime_type": "application/json",
                "schema": schema,
            }
        gen_cfg = _generation_config_for_model(model_name)
        if gen_cfg:
            kwargs["generation_config"] = gen_cfg
        return client.interactions.create(**kwargs)

    # Fase 1: Tentativa com Google Search (se habilitado e fora de cooldown de cota)
    search_allowed = not is_search_env_disabled() and now >= _SEARCH_DISABLED_UNTIL
    if search_allowed:
        try:
            interaction = _create_interaction(
                primary_model,
                user_prompt,
                sys_inst=_build_system_instruction(with_search=True),
                with_search=True,
                with_schema=True,
            )
            output_text = getattr(interaction, "output_text", None) or ""
            parsed = _extract_json_from_text(output_text)
            used_search = True
            used_model = primary_model
            sources = _extract_sources(interaction)
        except Exception as err:
            status = _get_error_status(err)
            last_error = err
            error_statuses.append(status)
            logger.warning(
                "Gemini search+schema failed on %s (status=%s): %s",
                primary_model,
                status,
                err,
            )

            if _is_auth_error(err, status):
                raise AiServiceError(
                    "Chave GEMINI_API_KEY inválida ou sem permissão. Verifique a chave configurada na Vercel.",
                    code="AI_AUTH_ERROR",
                    http_status=401,
                ) from err

            if status == 400 and (deadline - time.monotonic()) > 15.0:
                # Apenas quando o modelo rejeitar a combinação google_search + schema (400),
                # tenta a busca web em 2 etapas.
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
                    search_interaction = _create_interaction(
                        primary_model,
                        search_query_prompt,
                        with_search=True,
                        with_schema=False,
                    )
                    sources = _extract_sources(search_interaction)
                    research_text = getattr(search_interaction, "output_text", None) or ""

                    structured_prompt = (
                        f"{user_prompt}\n\n"
                        f"Resultado da pesquisa na web (use como fonte principal para preencher os campos):\n{research_text}"
                    )
                    structured_interaction = _create_interaction(
                        primary_model,
                        structured_prompt,
                        sys_inst=_build_system_instruction(with_search=False),
                        with_search=False,
                        with_schema=True,
                    )
                    output_text = getattr(structured_interaction, "output_text", None) or ""
                    parsed = _extract_json_from_text(output_text)
                    used_search = True
                    used_model = primary_model
                except Exception as err2:
                    status2 = _get_error_status(err2)
                    last_error = err2
                    error_statuses.append(status2)
                    logger.warning(
                        "Gemini 2-step search failed on %s (status=%s): %s",
                        primary_model,
                        status2,
                        err2,
                    )
                    if _is_quota_error(err2, status2) or status2 == 403:
                        search_quota_blocked = True
            elif _is_quota_error(err, status) or status == 403:
                search_quota_blocked = True
            elif _is_unavailable_error(err, status) or _is_timeout_error(err, status):
                primary_overloaded = True
    else:
        search_quota_blocked = not is_search_env_disabled()

    # Fase 2: Fallback direto sem Google Search percorrendo a cadeia de modelos
    if parsed is None:
        if primary_overloaded and len(candidate_models) > 1:
            phase2_models = [*candidate_models[1:], primary_model]
        else:
            phase2_models = list(candidate_models)

        sys_no_search = _build_system_instruction(with_search=False)
        for candidate in phase2_models:
            if time.monotonic() >= deadline:
                logger.warning("AI enrichment overall budget exhausted before trying %s", candidate)
                break
            try:
                interaction = _create_interaction(
                    candidate,
                    user_prompt,
                    sys_inst=sys_no_search,
                    with_search=False,
                    with_schema=True,
                )
                output_text = getattr(interaction, "output_text", None) or ""
                parsed = _extract_json_from_text(output_text)
                used_model = candidate
                used_search = False
                sources = []

                if search_quota_blocked:
                    _SEARCH_DISABLED_UNTIL = time.monotonic() + SEARCH_COOLDOWN_SECONDS
                    fallback_note = (
                        "Preenchido pelo conhecimento do modelo (busca web indisponível no plano/cota atual da API; "
                        "confira os dados da edição)."
                    )
                else:
                    fallback_note = (
                        "Preenchido com base no conhecimento do modelo (sugestões para sua conferência)."
                    )
                break
            except Exception as err:
                status = _get_error_status(err)
                last_error = err
                error_statuses.append(status)
                logger.warning(
                    "Gemini fallback failed on %s (status=%s): %s",
                    candidate,
                    status,
                    err,
                )
                if _is_auth_error(err, status):
                    raise AiServiceError(
                        "Chave GEMINI_API_KEY inválida ou sem permissão. Verifique a chave configurada na Vercel.",
                        code="AI_AUTH_ERROR",
                        http_status=401,
                    ) from err

    if parsed is None:
        non_none = [s for s in error_statuses if s is not None]
        if non_none and all(s == 429 for s in non_none):
            raise AiServiceError(
                "Limite de requisições da API Gemini atingido no momento. Aguarde alguns instantes ou verifique a cota da sua chave no Google AI Studio.",
                code="AI_QUOTA_EXCEEDED",
                http_status=429,
            )
        if any(s in (500, 502, 503) for s in non_none) or (
            last_error is not None and _is_unavailable_error(last_error, _get_error_status(last_error))
        ):
            raise AiServiceError(
                "Os servidores da IA Gemini estão temporariamente sobrecarregados (503). Tente novamente em alguns segundos.",
                code="AI_OVERLOADED",
                http_status=503,
            )
        if last_error is not None and _is_timeout_error(last_error, _get_error_status(last_error)):
            raise AiServiceError(
                "A consulta à IA Gemini excedeu o tempo limite. Tente novamente em instantes.",
                code="AI_TIMEOUT",
                http_status=504,
            )
        if any(s == 429 for s in non_none):
            raise AiServiceError(
                "A API Gemini retornou limite de cota (429) e indisponibilidade temporária nos modelos. Tente novamente em instantes.",
                code="AI_QUOTA_EXCEEDED",
                http_status=429,
            )
        raise AiServiceError(
            f"Erro ao consultar a IA (Gemini): {last_error or 'nenhum modelo respondeu'}",
            code="AI_ERROR",
            http_status=502,
        )

    fields, notes = _sanitize_fields(parsed, allowed_genres)

    if fallback_note:
        notes = f"{notes} {fallback_note}".strip() if notes else fallback_note

    return {
        "ok": True,
        "model": used_model,
        "used_search": used_search,
        "fields": fields,
        "sources": sources,
        "notes": notes,
    }


def _build_scan_schema(allowed_genres: List[str]) -> Dict[str, Any]:
    genre_prop: Dict[str, Any] = {
        "type": "string",
        "description": "Escolha EXATAMENTE uma classificação literária da lista permitida.",
    }
    if allowed_genres:
        genre_prop["enum"] = allowed_genres + [""]

    book_item_schema: Dict[str, Any] = {
        "type": "object",
        "properties": {
            "title": {
                "type": "string",
                "description": "Título completo da obra visível na capa ou lombada.",
            },
            "authors": {
                "type": "string",
                "description": "Autor(es) originais separados por vírgula. Nunca inclua tradutores aqui.",
            },
            "isbn": {
                "type": "string",
                "description": "ISBN-13 ou ISBN-10 (apenas dígitos/X) se visível na imagem ou conhecido com alta segurança para esta edição exata; caso contrário vazio ''.",
            },
            "tradutor": {
                "type": "string",
                "description": "Tradutor(es) da edição brasileira (vazio '' se obra original em língua portuguesa).",
            },
            "pais": {
                "type": "string",
                "description": "País de origem do autor/obra original em português (ex.: 'Brasil', 'Reino Unido', 'Estados Unidos').",
            },
            "ano_pub": {
                "type": "string",
                "description": "Ano de publicação de 4 dígitos desta edição ou da edição brasileira de referência.",
            },
            "selo": {
                "type": "string",
                "description": "Editora ou selo editorial visível na capa/lombada (ex.: 'Companhia das Letras', 'Darkside Books', 'Aleph', 'Penguin-Companhia').",
            },
            "grupo": {
                "type": "string",
                "description": "Grupo editorial principal ou nome da própria editora se independente.",
            },
            "colecao": {
                "type": "string",
                "description": "Nome da coleção editorial se visível/conhecido (ex.: 'Clássicos Zahar'), ou '' se não houver.",
            },
            "pages": {
                "type": "integer",
                "description": "Número estimado de páginas desta edição (0 se impossível estimar).",
            },
            "genre": genre_prop,
            "genero_autor": {
                "type": "string",
                "description": "'Masculino', 'Feminino' ou 'Misto'.",
            },
            "formato": {
                "type": "string",
                "description": "Formato observado fisicamente na foto ('Capa Dura', 'Brochura', 'Box Capa Dura', 'Box Brochura' ou 'E-book').",
            },
            "synopsis": {
                "type": "string",
                "description": "Sinopse editorial clara e fiel em português do Brasil (1 parágrafo curto, sem spoilers).",
            },
            "confidence": {
                "type": "string",
                "enum": ["alta", "media", "baixa"],
                "description": "Confiança na identificação visual do livro na foto.",
            },
            "visual_notes": {
                "type": "string",
                "description": "Nota breve em português sobre detalhes observados na capa/lombada (ex.: edição de luxo, capa dura, selo identificado ou trecho parcialmente oculto).",
            },
        },
        "required": [
            "title",
            "authors",
            "isbn",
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
            "confidence",
            "visual_notes",
        ],
    }

    return {
        "type": "object",
        "properties": {
            "detected_mode": {
                "type": "string",
                "enum": ["single", "shelf"],
                "description": "'single' se a foto foca uma única obra principal; 'shelf' se há 2 ou mais livros visíveis em pilha, mesa ou prateleira.",
            },
            "scene_summary": {
                "type": "string",
                "description": "Resumo curto em português do que foi detectado na imagem.",
            },
            "books": {
                "type": "array",
                "items": book_item_schema,
                "description": "Lista de livros efetivamente visíveis e legíveis na imagem (máximo 20). Nunca invente títulos que não estão na foto.",
            },
        },
        "required": ["detected_mode", "scene_summary", "books"],
    }


def _parse_image_payload(payload: Dict[str, Any]) -> Tuple[str, str]:
    raw_image = str(payload.get("image_base64") or "").strip()
    mime_type = str(payload.get("mime_type") or "").strip().lower()

    if not raw_image:
        raise ValueError("Envie uma imagem da capa ou estante para análise.")

    data_url_match = re.match(
        r"^data:(image/[a-z0-9.+-]+);base64,(.+)$",
        raw_image,
        flags=re.IGNORECASE | re.DOTALL,
    )
    if data_url_match:
        mime_type = data_url_match.group(1).lower()
        raw_image = data_url_match.group(2).strip()

    raw_image = re.sub(r"\s+", "", raw_image)
    if not raw_image:
        raise ValueError("Imagem vazia ou inválida.")

    if len(raw_image) > MAX_SCAN_IMAGE_B64_CHARS:
        raise ValueError(
            "A imagem enviada está muito grande. Tente novamente — o app comprime automaticamente fotos antes do envio."
        )

    allowed_mimes = {"image/jpeg", "image/jpg", "image/png", "image/webp", "image/heic", "image/heif"}
    if mime_type == "image/jpg":
        mime_type = "image/jpeg"
    if mime_type not in allowed_mimes:
        mime_type = "image/jpeg"

    return raw_image, mime_type


def scan_books_from_image(payload: Dict[str, Any]) -> Dict[str, Any]:
    api_key = get_gemini_api_key()
    if not api_key:
        raise RuntimeError(
            "Chave GEMINI_API_KEY não configurada no servidor. "
            "Configure a variável de ambiente GEMINI_API_KEY na Vercel (ou no arquivo .env local)."
        )

    image_b64, mime_type = _parse_image_payload(payload)
    mode = str(payload.get("mode") or "auto").strip().lower()
    if mode not in {"auto", "single", "shelf"}:
        mode = "auto"

    raw_allowed = payload.get("allowed_genres")
    if isinstance(raw_allowed, list) and raw_allowed:
        allowed_genres = [str(g).strip() for g in raw_allowed if str(g).strip()]
    else:
        allowed_genres = list(DEFAULT_LITERARY_CLASSIFICATIONS)

    mode_instruction = (
        "A foto foca UMA ÚNICA capa de livro principal. Retorne apenas essa obra principal no array 'books' "
        "com o máximo de detalhes editoriais observáveis e bibliográficos."
        if mode == "single"
        else (
            "A foto contém UMA PILHA OU PRATELEIRA com vários livros (capas ou lombadas). "
            "Liste TODOS os livros claramente legíveis na ordem de leitura (esquerda para direita / topo para baixo), "
            "até no máximo 20 obras. Ignore livros totalmente borrados ou ilegíveis — nunca invente títulos."
            if mode == "shelf"
            else (
                "Analise a imagem automaticamente: se houver um único livro principal em foco, retorne 'detected_mode': 'single' "
                "com 1 item em 'books'; se houver 2 ou mais livros visíveis em pilha, mesa ou prateleira, retorne "
                "'detected_mode': 'shelf' listando cada livro legível (máximo 20). Nunca invente títulos que não estejam visíveis."
            )
        )
    )

    system_instruction = (
        "Você é um catalogador bibliográfico especialista em reconhecimento visual de capas e lombadas de livros "
        "em português do Brasil e edições internacionais.\n"
        "REGRAS IMPORTANTES:\n"
        "1. Leia com máxima fidelidade o título, subtítulo, autor, selo/editora, coleção e tradutor impressos na capa ou lombada.\n"
        "2. Observe pistas físicas da foto para o campo 'formato' (ex.: lombada rígida/tecido/capa dura → 'Capa Dura'; "
        "capa flexível → 'Brochura'; caixa com volumes → 'Box Capa Dura' ou 'Box Brochura').\n"
        "3. Preencha 'pais' com o país de origem do autor/obra original em português, 'genre' usando EXATAMENTE uma opção "
        "da lista permitida, 'genero_autor' ('Masculino', 'Feminino' ou 'Misto') e uma sinopse fiel e concisa em português.\n"
        "4. Se a imagem não mostrar nenhum livro reconhecível, retorne 'books': [] e explique em 'scene_summary'.\n"
        "5. Separe claramente 'authors' (autor original) de 'tradutor' (deixe '' se obra original em português)."
    )

    user_prompt = (
        f"{mode_instruction}\n\n"
        "Lista permitida de Classificações Literárias (campo 'genre'):\n"
        + "\n".join(f"- {g}" for g in allowed_genres)
    )

    schema = _build_scan_schema(allowed_genres)
    candidate_models = get_candidate_models()
    deadline = time.monotonic() + OVERALL_BUDGET_SECONDS

    client = genai.Client(
        api_key=api_key,
        http_options=types.HttpOptions(
            timeout=SCAN_CALL_TIMEOUT_MS,
            retry_options=types.HttpRetryOptions(attempts=1),
        ),
    )

    parsed: Optional[Dict[str, Any]] = None
    used_model = candidate_models[0]
    error_statuses: List[Optional[int]] = []
    last_error: Optional[Exception] = None

    for candidate in candidate_models:
        if time.monotonic() >= deadline:
            logger.warning("Cover scan budget exhausted before trying %s", candidate)
            break
        try:
            kwargs: Dict[str, Any] = {
                "model": candidate,
                "input": [
                    {
                        "type": "image",
                        "data": image_b64,
                        "mime_type": mime_type,
                    },
                    {
                        "type": "text",
                        "text": user_prompt,
                    },
                ],
                "system_instruction": system_instruction,
                "response_format": {
                    "type": "text",
                    "mime_type": "application/json",
                    "schema": schema,
                },
                "store": False,
            }
            gen_cfg = _generation_config_for_model(candidate)
            if gen_cfg:
                kwargs["generation_config"] = gen_cfg

            interaction = client.interactions.create(**kwargs)
            output_text = getattr(interaction, "output_text", None) or ""
            parsed = _extract_json_from_text(output_text)
            used_model = candidate
            break
        except Exception as err:
            status = _get_error_status(err)
            last_error = err
            error_statuses.append(status)
            logger.warning("Gemini cover scan failed on %s (status=%s): %s", candidate, status, err)
            if _is_auth_error(err, status):
                raise AiServiceError(
                    "Chave GEMINI_API_KEY inválida ou sem permissão. Verifique a chave configurada na Vercel.",
                    code="AI_AUTH_ERROR",
                    http_status=401,
                ) from err

    if parsed is None:
        non_none = [s for s in error_statuses if s is not None]
        if non_none and all(s == 429 for s in non_none):
            raise AiServiceError(
                "Limite de requisições da API Gemini atingido no momento. Aguarde alguns instantes e tente novamente.",
                code="AI_QUOTA_EXCEEDED",
                http_status=429,
            )
        if any(s in (500, 502, 503) for s in non_none) or (
            last_error is not None and _is_unavailable_error(last_error, _get_error_status(last_error))
        ):
            raise AiServiceError(
                "Os servidores da IA Gemini estão temporariamente sobrecarregados (503). Tente novamente em alguns segundos.",
                code="AI_OVERLOADED",
                http_status=503,
            )
        if last_error is not None and _is_timeout_error(last_error, _get_error_status(last_error)):
            raise AiServiceError(
                "A análise visual da imagem excedeu o tempo limite. Tente uma foto mais nítida ou com menos livros.",
                code="AI_TIMEOUT",
                http_status=504,
            )
        raise AiServiceError(
            f"Não foi possível analisar a imagem com a IA Gemini: {last_error or 'nenhum modelo respondeu'}",
            code="AI_ERROR",
            http_status=502,
        )

    raw_books = parsed.get("books")
    if not isinstance(raw_books, list):
        raw_books = []

    sanitized_books: List[Dict[str, Any]] = []
    for raw_item in raw_books[:20]:
        if not isinstance(raw_item, dict):
            continue
        fields, _ = _sanitize_fields(raw_item, allowed_genres)
        if not fields.get("title"):
            continue
        raw_isbn = re.sub(r"[^0-9X]", "", _clean_string(raw_item.get("isbn")).upper())
        isbn_clean = raw_isbn if len(raw_isbn) in (10, 13) else ""
        conf_raw = _clean_string(raw_item.get("confidence")).lower()
        confidence = conf_raw if conf_raw in {"alta", "media", "baixa"} else "media"
        sanitized_books.append({
            **fields,
            "isbn": isbn_clean,
            "confidence": confidence,
            "visual_notes": _clean_string(raw_item.get("visual_notes")),
        })

    detected_mode = str(parsed.get("detected_mode") or "").strip().lower()
    if detected_mode not in {"single", "shelf"}:
        detected_mode = "shelf" if len(sanitized_books) > 1 else "single"
    if mode == "single" and len(sanitized_books) > 1:
        sanitized_books = sanitized_books[:1]
        detected_mode = "single"

    return {
        "ok": True,
        "model": used_model,
        "detected_mode": detected_mode,
        "scene_summary": _clean_string(parsed.get("scene_summary")),
        "books": sanitized_books,
    }


def _build_difficulty_schema() -> Dict[str, Any]:
    item_schema: Dict[str, Any] = {
        "type": "object",
        "properties": {
            "bookId": {
                "type": "string",
                "description": "ID exato do livro recebido na entrada.",
            },
            "linguagem": {
                "type": "integer",
                "description": "Nota de 0 a 4: 0 atual e simples, 1 clara e cuidada, 2 clássica/formal, 3 muito elaborada, 4 arcaica, em verso ou muito elaborada.",
            },
            "estrutura": {
                "type": "integer",
                "description": "Nota de 0 a 3: 0 linear, 1 poucos desvios/flashbacks, 2 múltiplas vozes/saltos, 3 fragmentada, muitos narradores ou experimental.",
            },
            "densidade": {
                "type": "integer",
                "description": "Nota de 0 a 3: 0 entretenimento leve, 1 reflexão leve, 2 temas densos, 3 filosófica ou exigindo muito contexto histórico/cultural.",
            },
            "alertas": {
                "type": "array",
                "items": {"type": "string"},
                "description": (
                    "Alertas de maturidade de conteúdo (não somam pontos). Use APENAS quando realmente presentes na obra, "
                    "preferindo termos como: 'Violência', 'Sexo', 'Suicídio', 'Terror intenso', 'Drogas', 'Linguagem explícita'. "
                    "Retorne [] se não houver alertas relevantes."
                ),
            },
            "serie": {
                "type": "string",
                "description": "Nome canônico da série em português se a obra fizer parte de uma série numerada (ex.: 'Harry Potter', 'O Senhor dos Anéis', 'Percy Jackson e os Olimpianos', 'As Crônicas de Gelo e Fogo'). Vazio '' se livro independente.",
            },
            "serie_ordem": {
                "type": "integer",
                "description": "Ordem numérica do livro na série (1, 2, 3...) ou 0 se livro independente.",
            },
            "categoria": {
                "type": "string",
                "enum": ["trilha", "infantil", "consulta"],
                "description": (
                    "'trilha' para obras literárias/narrativas ou não-ficção narrativa da trilha; "
                    "'infantil' para livros infantis leves opcionais (ex.: O Menino Maluquinho, Peter Pan, Monteiro Lobato infantil); "
                    "'consulta' para dicionários, atlas, gramáticas, manuais técnicos, autoajuda/finanças práticas ou guias de referência."
                ),
            },
            "porque_agora": {
                "type": "string",
                "description": "Frase muito curta em português (até 9 palavras) explicando o atrativo da obra na trilha (ex.: 'Porta de entrada para García Márquez', 'Clássico enxuto em capítulos curtos').",
            },
        },
        "required": [
            "bookId",
            "linguagem",
            "estrutura",
            "densidade",
            "alertas",
            "serie",
            "serie_ordem",
            "categoria",
            "porque_agora",
        ],
    }

    return {
        "type": "object",
        "properties": {
            "ratings": {
                "type": "array",
                "items": item_schema,
                "description": "Uma avaliação por livro enviado na entrada, preservando exatamente o bookId.",
            }
        },
        "required": ["ratings"],
    }


def _clamp_int(val: Any, low: int, high: int, default: int = 0) -> int:
    try:
        num = int(round(float(val)))
        return max(low, min(high, num))
    except (TypeError, ValueError):
        return default


def rate_books_difficulty(payload: Dict[str, Any]) -> Dict[str, Any]:
    api_key = get_gemini_api_key()
    if not api_key:
        raise RuntimeError(
            "Chave GEMINI_API_KEY não configurada no servidor. "
            "Configure a variável de ambiente GEMINI_API_KEY na Vercel (ou no arquivo .env local)."
        )

    raw_books = payload.get("books")
    if not isinstance(raw_books, list) or len(raw_books) == 0:
        # Also allow single-book shorthand payload
        if payload.get("title"):
            raw_books = [payload]
        else:
            raise ValueError("Envie ao menos um livro com título para avaliação de dificuldade.")

    books_input: List[Dict[str, Any]] = []
    for idx, item in enumerate(raw_books[:15]):
        if not isinstance(item, dict):
            continue
        title = _clean_string(item.get("title"))
        if not title:
            continue
        books_input.append({
            "bookId": _clean_string(item.get("bookId") or item.get("id")) or f"book_{idx}",
            "title": title,
            "authors": _clean_string(item.get("authors")),
            "pages": _clean_string(item.get("pages")),
            "genre": _clean_string(item.get("genre")),
            "synopsis": _clean_string(item.get("synopsis"))[:350],
        })

    if not books_input:
        raise ValueError("Nenhum livro válido com título foi informado.")

    system_instruction = (
        "Você é um curador literário especialista em formação de leitores e nivelamento de leitura.\n"
        "Avalie cada livro segundo a rubrica exata de 3 critérios subjetivos (a extensão por páginas é calculada automaticamente pelo app):\n"
        "- linguagem (0 a 4): 0 = atual e simples; 1 = clara/moderna; 2 = clássica/formal; 3 = muito elaborada/densa; 4 = arcaica, em verso ou altamente erudita.\n"
        "- estrutura (0 a 3): 0 = linear; 1 = poucos flashbacks/duas vozes; 2 = múltiplos narradores/saltos; 3 = fragmentada, experimental ou labiríntica.\n"
        "- densidade (0 a 3): 0 = entretenimento; 1 = reflexão acessível; 2 = temas densos/psicológicos/sociais; 3 = filosófica ou exige muito contexto.\n"
        "CALIBRAÇÃO DE REFERÊNCIA:\n"
        "- 'Harry Potter e a pedra filosofal': linguagem=0, estrutura=0, densidade=0 (com 263p => +1 extensão = 1 pt => nível 1).\n"
        "- 'A Morte de Ivan Ilitch': linguagem=1, estrutura=0, densidade=2 (com 112p => +0 = 3 pts => nível 2).\n"
        "- 'Cem Anos de Solidão': linguagem=2, estrutura=3, densidade=2 (com 448p => +2 = 9 pts => nível 5).\n"
        "- 'Ilíada' / 'Odisseia' / 'Ulisses': linguagem=4, estrutura=2 ou 3, densidade=3 (nível 6).\n"
        "SEPARAÇÃO DE CATEGORIA:\n"
        "- 'infantil': literatura infantil leve opcional (ex.: O Menino Maluquinho, Peter Pan, Reinações de Narizinho).\n"
        "- 'consulta': dicionários, atlas, gramáticas, guias, Bíblia, livros de finanças práticas/autoajuda/estudo técnico.\n"
        "- 'trilha': demais romances, contos, clássicos, fantasia, suspense, biografias narrativas, ensaios literários.\n"
        "Retorne exatamente um objeto em 'ratings' para cada livro enviado, preservando o 'bookId'."
    )

    user_prompt = (
        "Classifique os livros abaixo para a Trilha de Leitura:\n"
        + json.dumps(books_input, ensure_ascii=False, indent=2)
    )

    schema = _build_difficulty_schema()
    candidate_models = get_candidate_models()
    deadline = time.monotonic() + OVERALL_BUDGET_SECONDS

    client = genai.Client(
        api_key=api_key,
        http_options=types.HttpOptions(
            timeout=SCAN_CALL_TIMEOUT_MS,
            retry_options=types.HttpRetryOptions(attempts=1),
        ),
    )

    parsed: Optional[Dict[str, Any]] = None
    used_model = candidate_models[0]
    error_statuses: List[Optional[int]] = []
    last_error: Optional[Exception] = None

    for candidate in candidate_models:
        if time.monotonic() >= deadline:
            break
        try:
            kwargs: Dict[str, Any] = {
                "model": candidate,
                "input": user_prompt,
                "system_instruction": system_instruction,
                "response_format": {
                    "type": "text",
                    "mime_type": "application/json",
                    "schema": schema,
                },
                "store": False,
            }
            gen_cfg = _generation_config_for_model(candidate)
            if gen_cfg:
                kwargs["generation_config"] = gen_cfg

            interaction = client.interactions.create(**kwargs)
            output_text = getattr(interaction, "output_text", None) or ""
            parsed = _extract_json_from_text(output_text)
            used_model = candidate
            break
        except Exception as err:
            status = _get_error_status(err)
            last_error = err
            error_statuses.append(status)
            logger.warning("Gemini difficulty rating failed on %s (status=%s): %s", candidate, status, err)
            if _is_auth_error(err, status):
                raise AiServiceError(
                    "Chave GEMINI_API_KEY inválida ou sem permissão.",
                    code="AI_AUTH_ERROR",
                    http_status=401,
                ) from err

    if parsed is None:
        non_none = [s for s in error_statuses if s is not None]
        if non_none and all(s == 429 for s in non_none):
            raise AiServiceError(
                "Limite de requisições da API Gemini atingido no momento. Aguarde alguns instantes e tente novamente.",
                code="AI_QUOTA_EXCEEDED",
                http_status=429,
            )
        if any(s in (500, 502, 503) for s in non_none) or (
            last_error is not None and _is_unavailable_error(last_error, _get_error_status(last_error))
        ):
            raise AiServiceError(
                "Os servidores da IA Gemini estão temporariamente sobrecarregados (503). Tente novamente em instantes.",
                code="AI_OVERLOADED",
                http_status=503,
            )
        if last_error is not None and _is_timeout_error(last_error, _get_error_status(last_error)):
            raise AiServiceError(
                "A consulta à IA Gemini excedeu o tempo limite. Tente um lote menor.",
                code="AI_TIMEOUT",
                http_status=504,
            )
        raise AiServiceError(
            f"Erro ao classificar livros com a IA Gemini: {last_error or 'nenhum modelo respondeu'}",
            code="AI_ERROR",
            http_status=502,
        )

    raw_ratings = parsed.get("ratings")
    if not isinstance(raw_ratings, list):
        raw_ratings = []

    sanitized: List[Dict[str, Any]] = []
    for item in raw_ratings:
        if not isinstance(item, dict):
            continue
        raw_alerts = item.get("alertas")
        alerts = (
            [_clean_string(a) for a in raw_alerts if _clean_string(a)]
            if isinstance(raw_alerts, list)
            else []
        )
        raw_cat = _clean_string(item.get("categoria")).lower()
        categoria = raw_cat if raw_cat in {"trilha", "infantil", "consulta"} else "trilha"
        serie = _clean_string(item.get("serie"))
        raw_order = item.get("serie_ordem")
        try:
            order_int = int(raw_order) if raw_order is not None else 0
        except (TypeError, ValueError):
            order_int = 0
        serie_ordem = order_int if (serie and order_int > 0) else None

        sanitized.append({
            "bookId": _clean_string(item.get("bookId")),
            "linguagem": _clamp_int(item.get("linguagem"), 0, 4, 1),
            "estrutura": _clamp_int(item.get("estrutura"), 0, 3, 0),
            "densidade": _clamp_int(item.get("densidade"), 0, 3, 1),
            "alertas": alerts[:6],
            "serie": serie,
            "serie_ordem": serie_ordem,
            "categoria": categoria,
            "porque_agora": _clean_string(item.get("porque_agora"))[:120],
        })

    return {
        "ok": True,
        "model": used_model,
        "ratings": sanitized,
    }
