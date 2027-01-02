import os
from flask import Flask, jsonify, render_template, request, send_from_directory

try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass

from ai_service import (
    AiServiceError,
    enrich_book_metadata,
    get_candidate_models,
    get_gemini_model,
    is_ai_configured,
    rate_books_difficulty,
    scan_books_from_image,
)

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DIST_DIR = os.path.join(BASE_DIR, 'dist')

app = Flask(__name__)


@app.route('/')
def index():
    dist_index = os.path.join(DIST_DIR, 'index.html')
    if os.path.exists(dist_index):
        return send_from_directory(DIST_DIR, 'index.html')
    return render_template('index.html')


@app.route('/assets/<path:filename>')
def dist_assets(filename):
    assets_dir = os.path.join(DIST_DIR, 'assets')
    if os.path.exists(os.path.join(assets_dir, filename)):
        return send_from_directory(assets_dir, filename)
    return ('Not found', 404)


@app.route('/manifest.json')
def manifest():
    return send_from_directory('static', 'manifest.json', mimetype='application/json')


@app.route('/sw.js')
def service_worker():
    return send_from_directory('static', 'sw.js', mimetype='application/javascript')


@app.route('/api/ai/status', methods=['GET'])
def ai_status():
    return jsonify({
        'configured': is_ai_configured(),
        'model': get_gemini_model(),
        'fallback_models': get_candidate_models()[1:],
    })


@app.route('/api/ai/enrich-book', methods=['POST'])
def api_enrich_book():
    if not is_ai_configured():
        return jsonify({
            'ok': False,
            'error': 'Chave GEMINI_API_KEY não configurada no servidor. Configure a variável GEMINI_API_KEY na Vercel ou no arquivo .env local.',
            'code': 'AI_NOT_CONFIGURED',
        }), 503

    payload = request.get_json(silent=True) or {}
    try:
        result = enrich_book_metadata(payload)
        return jsonify(result), 200
    except ValueError as err:
        return jsonify({'ok': False, 'error': str(err), 'code': 'INVALID_INPUT'}), 400
    except RuntimeError as err:
        return jsonify({'ok': False, 'error': str(err), 'code': 'AI_NOT_CONFIGURED'}), 503
    except AiServiceError as err:
        app.logger.warning('Falha controlada na IA (%s / HTTP %s): %s', err.code, err.http_status, err)
        return jsonify({
            'ok': False,
            'error': str(err),
            'code': err.code,
        }), err.http_status
    except Exception as err:
        app.logger.exception('Erro ao enriquecer metadados do livro com Gemini')
        return jsonify({
            'ok': False,
            'error': f'Erro ao consultar a IA (Gemini): {err}',
            'code': 'AI_ERROR',
        }), 502


@app.route('/api/ai/scan-cover', methods=['POST'])
def api_scan_cover():
    if not is_ai_configured():
        return jsonify({
            'ok': False,
            'error': 'Chave GEMINI_API_KEY não configurada no servidor. Configure a variável GEMINI_API_KEY na Vercel ou no arquivo .env local.',
            'code': 'AI_NOT_CONFIGURED',
        }), 503

    payload = request.get_json(silent=True) or {}
    try:
        result = scan_books_from_image(payload)
        return jsonify(result), 200
    except ValueError as err:
        return jsonify({'ok': False, 'error': str(err), 'code': 'INVALID_INPUT'}), 400
    except RuntimeError as err:
        return jsonify({'ok': False, 'error': str(err), 'code': 'AI_NOT_CONFIGURED'}), 503
    except AiServiceError as err:
        app.logger.warning('Falha controlada na leitura visual (%s / HTTP %s): %s', err.code, err.http_status, err)
        return jsonify({
            'ok': False,
            'error': str(err),
            'code': err.code,
        }), err.http_status
    except Exception as err:
        app.logger.exception('Erro ao analisar capa de livro com Gemini')
        return jsonify({
            'ok': False,
            'error': f'Erro ao analisar a imagem com a IA (Gemini): {err}',
            'code': 'AI_ERROR',
        }), 502


@app.route('/api/ai/rate-difficulty', methods=['POST'])
def api_rate_difficulty():
    if not is_ai_configured():
        return jsonify({
            'ok': False,
            'error': 'Chave GEMINI_API_KEY não configurada no servidor. Configure a variável GEMINI_API_KEY na Vercel ou no arquivo .env local.',
            'code': 'AI_NOT_CONFIGURED',
        }), 503

    payload = request.get_json(silent=True) or {}
    try:
        result = rate_books_difficulty(payload)
        return jsonify(result), 200
    except ValueError as err:
        return jsonify({'ok': False, 'error': str(err), 'code': 'INVALID_INPUT'}), 400
    except RuntimeError as err:
        return jsonify({'ok': False, 'error': str(err), 'code': 'AI_NOT_CONFIGURED'}), 503
    except AiServiceError as err:
        app.logger.warning('Falha controlada na classificação de dificuldade (%s / HTTP %s): %s', err.code, err.http_status, err)
        return jsonify({
            'ok': False,
            'error': str(err),
            'code': err.code,
        }), err.http_status
    except Exception as err:
        app.logger.exception('Erro ao classificar dificuldade do livro com Gemini')
        return jsonify({
            'ok': False,
            'error': f'Erro ao classificar dificuldade com a IA (Gemini): {err}',
            'code': 'AI_ERROR',
        }), 502


if __name__ == '__main__':
    app.run(debug=True, port=5000)
