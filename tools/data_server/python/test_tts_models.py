"""Offline tests for editor and batch TTS. No Google account or audio files required."""
import io
import json
import tempfile
import unittest
from email.message import Message
from pathlib import Path
from unittest.mock import Mock, patch

from google.api_core.exceptions import PermissionDenied

from . import server
from . import tts_core as tts


class ChirpTest(unittest.TestCase):
    def test_speaks_plain_text_once_in_the_selected_language(self):
        for lang, locale in tts.LANGUAGES.items():
            with self.subTest(lang=lang):
                client = Mock()
                client.synthesize_speech.return_value.audio_content = b"mock"
                with patch.object(tts.wave, "open") as read:
                    wav = read.return_value.__enter__.return_value
                    wav.getnchannels.return_value = 1
                    wav.getsampwidth.return_value = 2
                    wav.getframerate.return_value = tts.TTS_SAMPLE_RATE
                    tts.synthesize("Test", lang, client)

                client.synthesize_speech.assert_called_once()
                request = client.synthesize_speech.call_args.kwargs
                self.assertIsNone(request["retry"])
                self.assertEqual(request["input"], tts.texttospeech.SynthesisInput(text="Test"))
                self.assertTrue(tts.TTS_VOICES[lang].startswith(f"{locale}-Chirp3-HD-"))
                self.assertEqual(request["voice"], tts.texttospeech.VoiceSelectionParams(
                    language_code=locale, name=tts.TTS_VOICES[lang]
                ))

    @patch.object(tts, "tts_client")
    def test_invalid_language_or_voice_never_calls_google(self, client):
        self.assertFalse(tts._generate_tts("Test", "unknown", "unused")["success"])
        with patch.dict(tts.TTS_VOICES, {"fr": "fr-FR-other"}):
            self.assertFalse(tts._generate_tts("Test", "fr", "unused")["success"])
        client.assert_not_called()

    @patch.object(tts, "tts_client")
    def test_permission_error_has_no_retry(self, client):
        client.return_value.synthesize_speech.side_effect = PermissionDenied("denied")
        result = tts._generate_tts("Test", "de", "unused")
        self.assertFalse(result["success"])
        self.assertIn("denied", result["error"])
        client.return_value.synthesize_speech.assert_called_once()

    def test_wav_is_temporary_and_failed_conversion_preserves_existing_mp3(self):
        with tempfile.TemporaryDirectory() as output:
            root = Path(output)
            mp3 = root / "fr1.mp3"
            mp3.write_bytes(b"existing recording")

            def convert(wav, target):
                self.assertTrue(wav.is_file())
                target.write_bytes(b"new recording")

            with (
                patch.object(tts, "OUTPUT_BASE", root),
                patch.object(tts, "tts_client"),
                patch.object(tts, "synthesize", return_value=b"\x00\x00" * 24_000),
                patch.object(tts, "convert_to_mp3", side_effect=RuntimeError("conversion failed")) as encode,
            ):
                failed = tts._generate_tts("Test", "fr", "fr1")
                self.assertFalse(failed["success"])
                self.assertEqual(mp3.read_bytes(), b"existing recording")
                self.assertEqual(list(root.iterdir()), [mp3])

                encode.side_effect = convert
                success = tts._generate_tts("Test", "fr", "fr1")
                self.assertTrue(success["success"])
                self.assertEqual(mp3.read_bytes(), b"new recording")
                self.assertEqual(list(root.iterdir()), [mp3])


class EditorRequestTest(unittest.TestCase):
    def post(self, payload, *, sentence):
        data = json.dumps(payload).encode()
        handler = Mock()
        handler.headers = Message()
        handler.headers["Content-Type"] = "application/json"
        handler.headers["Content-Length"] = str(len(data))
        handler.rfile = io.BytesIO(data)
        server.TTSHandler._generate_audio(handler, sentence=sentence)
        return handler._send_json.call_args.args

    @patch.object(server, "generate_single_sentence", return_value={"success": True})
    @patch.object(server, "generate_single_term", return_value={"success": True})
    def test_term_and_sentence_do_not_require_a_model(self, term, sentence):
        self.assertEqual(self.post({"id": 4}, sentence=False)[1], 200)
        term.assert_called_once_with(4)
        self.assertEqual(self.post({"id": 2, "lang": "de"}, sentence=True)[1], 200)
        sentence.assert_called_once_with(2, "de")

    @patch.object(server, "generate_single_sentence")
    @patch.object(server, "generate_single_term")
    def test_rejects_old_requests_for_unavailable_models_before_synthesis(self, term, sentence):
        for is_sentence in (True, False):
            data, status = self.post(
                {"id": 1, "lang": "fr", "model": "unavailable"}, sentence=is_sentence
            )
            self.assertEqual(status, 400)
            self.assertFalse(data["success"])
        term.assert_not_called()
        sentence.assert_not_called()


class BatchTest(unittest.TestCase):
    @patch.object(tts, "_generate_tts")
    def test_batch_uses_selected_rows_and_never_calls_google_in_this_test(self, generate):
        from argparse import Namespace
        from . import tts_generate as cli

        args = Namespace(command="terms", ids=cli.parse_id_range("1-2,2"), lang="fr")
        term = {"id": "1", "lang": "fr", "term_text": "avoir", "category": "verb"}
        with patch.object(cli, "load_terms", return_value=[term]) as load:
            list(cli.run_batch(args))
        load.assert_called_once_with([1, 2], "fr")
        generate.assert_called_once_with("avoir", "fr", "term_fr1")
        generate.reset_mock()
        args.command, args.lang = "sentences", "both"
        row = {"id": "1", "fr": "Nous {avons|#1} faim.", "de": "Wir haben Hunger."}
        with patch.object(cli, "load_rows", return_value=[row]):
            list(cli.run_batch(args))
        self.assertEqual([call.args[0] for call in generate.call_args_list],
                         ["Nous avons faim.", "Wir haben Hunger."])
