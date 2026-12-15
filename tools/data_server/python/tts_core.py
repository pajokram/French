# Kernfunktionen für TTS (Google API, Synthese, etc.)
import io
import re
import subprocess
import tempfile
import wave
from pathlib import Path

from google.api_core.exceptions import PermissionDenied
from google.cloud import texttospeech

from .csv_utils import load_rows, load_terms
from .config import OUTPUT_BASE, TTS_VOICES, TTS_SAMPLE_RATE
from .audio_utils import smart_trim_start

CHIRP = "chirp-3-hd"
MODELS = (CHIRP, "gemini-2.5-flash-tts", "gemini-2.5-pro-tts")
LANGUAGES = {"fr": "fr-FR", "de": "de-DE"}
SENTENCE_PROMPTS = {
    "fr": (
        "Lis le texte mot pour mot en français de France, comme dans une conversation "
        "naturelle. Articule clairement, avec un rythme posé et fluide. Respecte les "
        "liaisons et les lettres muettes. Adapte l’intonation au sens de la phrase."
    ),
    "de": (
        "Sprich den Text wortgetreu auf Hochdeutsch wie in einem natürlichen Gespräch. "
        "Sprich deutlich, ruhig und flüssig. Betone den Satz passend zu seiner Bedeutung."
    ),
}
TERM_PROMPTS = {
    "fr": "Prononce uniquement le mot ou l’expression en français de France, clairement et sans commentaire.",
    "de": "Sprich nur das Wort oder den Ausdruck deutlich und neutral auf Hochdeutsch aus.",
}


def tts_client():
    return texttospeech.TextToSpeechClient()

def synthesize(text: str, lang: str, client, model: str, *, is_sentence: bool) -> bytes:
    """Use the selected Cloud TTS model exactly once, with separate style and spoken text."""
    if model not in MODELS:
        raise ValueError("Unbekanntes Sprachmodell.")
    if model == CHIRP:
        input_text = texttospeech.SynthesisInput(text=text)
        voice = texttospeech.VoiceSelectionParams(
            language_code=LANGUAGES[lang], name=TTS_VOICES[lang]
        )
    else:
        prompts = SENTENCE_PROMPTS if is_sentence else TERM_PROMPTS
        input_text = texttospeech.SynthesisInput(text=text, prompt=prompts[lang])
        voice = texttospeech.VoiceSelectionParams(
            language_code=LANGUAGES[lang], name="Enceladus", model_name=model
        )
    response = client.synthesize_speech(
        input=input_text,
        voice=voice,
        audio_config=texttospeech.AudioConfig(
            audio_encoding=texttospeech.AudioEncoding.LINEAR16,
            sample_rate_hertz=TTS_SAMPLE_RATE,
        ),
        retry=None,
    )
    # LINEAR16 already has a WAV header. Trim only the actual audio samples.
    with wave.open(io.BytesIO(response.audio_content), "rb") as wav:
        if (wav.getnchannels(), wav.getsampwidth(), wav.getframerate()) != (1, 2, TTS_SAMPLE_RATE):
            raise ValueError("Unerwartetes Audioformat von Google TTS.")
        return wav.readframes(wav.getnframes())


def save_wav(pcm_data: bytes, wav_path: Path, sample_rate: int):
    wav_path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(wav_path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)  # 16 bit
        wf.setframerate(sample_rate)
        wf.writeframes(pcm_data)

def convert_to_mp3(wav_path: Path, mp3_path: Path, bitrate="96k"):
    subprocess.run([
        "ffmpeg", "-y",
        "-i", str(wav_path),
        "-b:a", bitrate,
        str(mp3_path)
    ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

# Markup-Parsing und Platzhalter für TTS
BRACKETS_RE = re.compile(r"\[([^\]]+)\]")
BRACES_CONTENT_RE = re.compile(r"\{([^}|]+)(?:\|[^}]*)?\}")
WS_RE = re.compile(r"\s+")

PLACEHOLDER_REPLACEMENTS = {
    # Französisch
    "qc.": "quelque chose",
    "qn.": "quelqu'un",
    # Deutsch
    "etw.": "etwas",
    "jdn.": "jemanden",
    "jdm.": "jemandem",
    "jds.": "jemandes",
    "jmd.": "jemand",
    "jmdn.": "jemanden",
    "jmdm.": "jemandem",
    "jmds.": "jemandes",
}

def replace_placeholders_for_tts(text: str) -> str:
    for short, long in PLACEHOLDER_REPLACEMENTS.items():
        text = re.sub(re.escape(short), long, text, flags=re.IGNORECASE)
    return text

def strip_markup_for_tts(text: str) -> str:
    def replace_brackets(match):
        content = match.group(1)
        first_alternative = content.split("|")[0]
        return first_alternative
    text = BRACKETS_RE.sub(replace_brackets, text)
    text = BRACES_CONTENT_RE.sub(r"\1", text)
    text = re.sub(r"[{}]", "", text)
    text = replace_placeholders_for_tts(text)
    text = WS_RE.sub(" ", text).strip()
    return text

def _generate_tts(text: str, lang: str, base: str, model: str, *, is_sentence: bool) -> dict:
    if model not in MODELS or lang not in LANGUAGES:
        return {"success": False, "error": "Unbekanntes Sprachmodell oder unbekannte Sprache."}
    mp3_path = OUTPUT_BASE / f"{base}.mp3"
    wav_path = OUTPUT_BASE / "wav" / f"{base}.wav"
    try:
        pcm = synthesize(text, lang, tts_client(), model, is_sentence=is_sentence)
        if not pcm:
            raise ValueError("Google TTS hat keine Audiodaten zurückgegeben.")
        pcm = smart_trim_start(pcm, sample_rate=TTS_SAMPLE_RATE)
        # Keep the existing recording available if synthesis or conversion fails.
        wav_path.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(dir=wav_path.parent) as temp:
            wav = Path(temp) / wav_path.name
            mp3 = Path(temp) / mp3_path.name
            save_wav(pcm, wav, TTS_SAMPLE_RATE)
            convert_to_mp3(wav, mp3)
            if not mp3.stat().st_size:
                raise ValueError("Die MP3-Datei ist leer.")
            wav.replace(wav_path)
            mp3.replace(mp3_path)
        return {"success": True, "path": str(mp3_path), "model": model}
    except PermissionDenied as error:
        if model != CHIRP:
            return {
                "success": False,
                "error": "Google verweigert Gemini-TTS. Prüfe für das Dienstkonto die "
                         "Berechtigung aiplatform.endpoints.predict und den API-Zugriff.",
            }
        return {"success": False, "error": str(error)}
    except Exception as error:
        return {"success": False, "error": str(error)}


def generate_single_sentence(sentence_id: int, lang: str, model: str = CHIRP) -> dict:
    rows = load_rows([sentence_id])
    if not rows:
        return {"success": False, "error": f"Sentence {sentence_id} not found"}
    return generate_sentence_row(rows[0], lang, model)


def generate_sentence_row(row: dict, lang: str, model: str = CHIRP) -> dict:
    sentence_id = int(row["id"])
    sentence = (row.get(lang) or "").strip()
    sentence = strip_markup_for_tts(sentence)
    if not sentence:
        return {"success": False, "error": f"No {lang} text for sentence {sentence_id}"}
    return _generate_tts(sentence, lang, f"{lang}{sentence_id}", model, is_sentence=True)


def get_article_for_term(term: dict) -> str:
    category = term.get("category", "")
    if category != "noun":
        return ""
    lang = term.get("lang", "")
    genus = term.get("genus", "")
    needs_vowel = term.get("needs_vowel_article", "").lower() in ("true", "1", "yes")
    # Französisch
    if lang == "fr":
        if needs_vowel:
            return "l'"
        if genus == "m":
            return "le"
        if genus == "f":
            return "la"
        if genus in ("mpl", "fpl", "pl"):
            return "les"
        return ""
    # Deutsch
    if lang == "de":
        if genus == "m":
            return "der"
        if genus == "f":
            return "die"
        if genus == "n":
            return "das"
        if genus in ("mpl", "fpl", "pl", "npl"):
            return "die"
        return ""
    return ""

def generate_single_term(term_id: int, model: str = CHIRP) -> dict:
    terms = load_terms([term_id])
    if not terms:
        return {"success": False, "error": f"Term {term_id} not found"}
    return generate_term_row(terms[0], model)


def generate_term_row(term: dict, model: str = CHIRP) -> dict:
    term_id = int(term["id"])
    lang = term.get("lang", "fr")
    term_text = (term.get("term_text") or "").strip()
    term_text = strip_markup_for_tts(term_text)
    # Artikel voranstellen, falls Nomen
    article = get_article_for_term(term)
    if article:
        if article.endswith("'"):
            term_text = f"{article}{term_text}"
        else:
            term_text = f"{article} {term_text}"
    if not term_text:
        return {"success": False, "error": f"No text for term {term_id}"}
    return _generate_tts(term_text, lang, f"term_{lang}{term_id}", model, is_sentence=False)
