"""Offline checks for the editor. No Google account or audio files required."""
import unittest
from unittest.mock import Mock, patch

from . import tts_core as tts


class ModelSelectionTest(unittest.TestCase):
    def test_voice_and_prompt_match_model_language_and_content(self):
        for model in tts.MODELS:
            for lang, locale in tts.LANGUAGES.items():
                for is_sentence in (True, False):
                    with self.subTest(model=model, lang=lang, sentence=is_sentence):
                        client = Mock()
                        client.synthesize_speech.return_value.audio_content = b"mock"
                        with patch.object(tts.wave, "open") as read:
                            wav = read.return_value.__enter__.return_value
                            wav.getnchannels.return_value = 1
                            wav.getsampwidth.return_value = 2
                            wav.getframerate.return_value = tts.TTS_SAMPLE_RATE
                            tts.synthesize("Test", lang, client, model, is_sentence=is_sentence)

                        client.synthesize_speech.assert_called_once()
                        request = client.synthesize_speech.call_args.kwargs
                        self.assertIsNone(request["retry"])
                        self.assertEqual(request["input"].text, "Test")
                        self.assertEqual(request["voice"].language_code, locale)
                        if model == tts.CHIRP:
                            self.assertEqual(request["voice"].name, tts.TTS_VOICES[lang])
                            self.assertFalse(request["voice"].model_name)
                            self.assertFalse(request["input"].prompt)
                        else:
                            prompts = tts.SENTENCE_PROMPTS if is_sentence else tts.TERM_PROMPTS
                            self.assertEqual(request["voice"].model_name, model)
                            self.assertEqual(request["input"].prompt, prompts[lang])
                            self.assertEqual(request["voice"].name, "Enceladus")

    @patch.object(tts, "tts_client")
    def test_unknown_model_never_calls_google(self, client):
        result = tts._generate_tts("Test", "fr", "unused", "unknown", is_sentence=True)
        self.assertFalse(result["success"])
        client.assert_not_called()

    @patch.object(tts, "tts_client")
    def test_permission_error_has_no_fallback(self, client):
        client.return_value.synthesize_speech.side_effect = tts.PermissionDenied("denied")
        result = tts._generate_tts("Test", "de", "unused", "gemini-2.5-pro-tts", is_sentence=True)
        self.assertFalse(result["success"])
        self.assertIn("aiplatform.endpoints.predict", result["error"])
        client.return_value.synthesize_speech.assert_called_once()


class BatchTest(unittest.TestCase):
    @patch.object(tts, "_generate_tts")
    def test_batch_uses_selected_rows_and_never_calls_google_in_this_test(self, generate):
        from argparse import Namespace
        from . import tts_generate as cli

        args = Namespace(command="terms", ids=cli.parse_id_range("1-2,2"), lang="fr", model=tts.CHIRP)
        term = {"id": "1", "lang": "fr", "term_text": "avoir", "category": "verb"}
        with patch.object(cli, "load_terms", return_value=[term]) as load:
            list(cli.run_batch(args))
        load.assert_called_once_with([1, 2], "fr")
        generate.assert_called_once_with("avoir", "fr", "term_fr1", tts.CHIRP, is_sentence=False)
        generate.reset_mock()
        args.command, args.lang = "sentences", "both"
        row = {"id": "1", "fr": "Nous {avons|#1} faim.", "de": "Wir haben Hunger."}
        with patch.object(cli, "load_rows", return_value=[row]):
            list(cli.run_batch(args))
        self.assertEqual([call.args[0] for call in generate.call_args_list],
                         ["Nous avons faim.", "Wir haben Hunger."])
