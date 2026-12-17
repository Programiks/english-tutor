# Local, free speech-to-text with Whisper (faster-whisper). Same outputs as transcribe.mjs:
#   <file>.txt   plain text
#   <file>.json  {"text", "language_code", "words": [{"text", "start", "end", "logprob"}]}
# Usage (from the project folder):
#   .venv-whisper\Scripts\python.exe .claude\skills\listen\scripts\transcribe_whisper.py <file> [--lang eng] [--limit -0.5] [--model large-v3-turbo] [--cpu]
import argparse, json, math, os, sys, time
from pathlib import Path

sys.stdout.reconfigure(encoding='utf-8')
sys.stderr.reconfigure(encoding='utf-8')

ap = argparse.ArgumentParser()
ap.add_argument('file')
ap.add_argument('--lang', default=None, help='eng, ukr ... (default: detect)')
ap.add_argument('--limit', type=float, default=-0.5, help='words below this logprob are doubtful')
ap.add_argument('--model', default='large-v3-turbo')
ap.add_argument('--cpu', action='store_true', help='force CPU')
a = ap.parse_args()

src = Path(a.file)
if not src.is_file():
    sys.exit(f'Файл не знайдено: {src}')

# NVIDIA CUDA libraries installed from pip live in site-packages/nvidia/*/bin; Windows must be told where.
for sub in ('cublas', 'cudnn'):
    for base in sys.path:
        d = Path(base) / 'nvidia' / sub / 'bin'
        if d.is_dir():
            os.add_dll_directory(str(d))
            os.environ['PATH'] = str(d) + os.pathsep + os.environ.get('PATH', '')

from faster_whisper import WhisperModel  # noqa: E402

LANG = {'eng': 'en', 'ukr': 'uk', 'rus': 'ru', 'deu': 'de', 'fra': 'fr', 'spa': 'es', 'pol': 'pl'}
lang = LANG.get(a.lang, a.lang) if a.lang else None
models_dir = Path(__file__).resolve().parents[4] / '.venv-whisper' / 'models'

def load(cpu):
    if cpu:
        return WhisperModel(a.model, device='cpu', compute_type='int8', download_root=str(models_dir)), 'процесор'
    return WhisperModel(a.model, device='cuda', compute_type='float16', download_root=str(models_dir)), 'відеокарта'

def run(cpu):
    model, dev = load(cpu)
    segments, info = model.transcribe(str(src), language=lang, word_timestamps=True, vad_filter=True)
    words, parts = [], []
    for seg in segments:  # lazy: CUDA errors show up here, on the first segment
        parts.append(seg.text.strip())
        for w in seg.words or []:
            p = max(w.probability, 1e-6)
            words.append({'text': w.word.strip(), 'start': round(w.start, 2), 'end': round(w.end, 2), 'logprob': round(math.log(p), 3), 'type': 'word'})
        m, s = divmod(int(seg.end), 60)
        print(f'\r  оброблено до {m}:{s:02d} з {int(info.duration // 60)}:{int(info.duration % 60):02d}', end='', file=sys.stderr, flush=True)
    print(file=sys.stderr)
    return words, parts, info, dev

t0 = time.time()
try:
    words, parts, info, dev = run(a.cpu)
except Exception as e:  # no GPU / CUDA libraries → CPU
    if a.cpu:
        raise
    print(f'\nВідеокарта недоступна ({e.__class__.__name__}: {str(e)[:120]}), рахую на процесорі.', file=sys.stderr)
    t0 = time.time()
    words, parts, info, dev = run(True)

text = ' '.join(parts).strip()
out = {'text': text, 'language_code': info.language, 'language_probability': round(info.language_probability, 3),
       'duration': round(info.duration, 1), 'engine': f'faster-whisper {a.model} ({dev})', 'words': words}
Path(f'{src}.json').write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding='utf-8')
Path(f'{src}.txt').write_text(text + '\n', encoding='utf-8')

fmt = lambda x: f'{int(x // 60)}:{int(x % 60):02d}'
unsure = [w for w in words if w['logprob'] < a.limit]
print(f'Мова: {info.language}  ·  {a.model} на {dev}  ·  {time.time() - t0:.0f} с на {fmt(info.duration)} запису')
print(f'\n{text}\n' if text else '\n(мови не знайдено: можливо, лише музика або тиша)\n')
if unsure:
    print(f'Сумнівні слова ({len(unsure)} з {len(words)}), розпізнавач не був певен:')
    for w in unsure:
        print(f"  {fmt(w['start'])}  {w['text']}  ({w['logprob']:.2f})")
elif words:
    print('Сумнівних слів немає.')
print(f'\nЗбережено: {src}.txt і {src}.json')
