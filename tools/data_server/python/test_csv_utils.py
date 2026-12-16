"""Integration checks with temporary CSV tables. No TTS requests."""
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from .csv_utils import merge_terms, reconcile_audio, recording_names
from .server import EditorTables


class CourseTableTest(unittest.TestCase):
    def setUp(self):
        temporary = TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.directory = Path(temporary.name)
        self.files = {
            'terms.csv': 'id;lang;tags\n1;fr;Alltag\n2;fr;Grundverben\n3;de;\n',
            'sentences.csv': 'id;fr;de\n2;Je {viens|#2}.;Ich {komme|#3}.\n',
            'term_links.csv': 'fr_id;de_id;priority\n1;3;1\n2;3;\n',
            'term_relations.csv': 'source;target;kind\n2;1;Synonym\n',
            'exercise_overrides.csv': 'sentence;term\n2;2\n',
        }
        for name, content in self.files.items():
            (self.directory / name).write_text(content, encoding='utf-8')

    def test_merge_remaps_only_term_ids_and_preserves_topics(self):
        self.assertEqual(merge_terms(self.directory, [2, 1]), 1)
        expected = {
            'terms.csv': 'id;lang;tags\n1;fr;Alltag,Grundverben\n3;de;\n',
            'sentences.csv': 'id;fr;de\n2;Je {viens|#1}.;Ich {komme|#3}.\n',
            'term_links.csv': 'fr_id;de_id;priority\n1;3;1\n',
            'term_relations.csv': 'source;target;kind\n',
            'exercise_overrides.csv': 'sentence;term\n2;1\n',
        }
        for name, content in expected.items():
            self.assertEqual((self.directory / name).read_text(), content)
            self.assertEqual((self.directory / (name + '.bak')).read_text(), self.files[name])

    def test_invalid_merge_leaves_every_table_untouched(self):
        for ids in ([1, 3], [1, 1], [1, 100]):
            with self.assertRaises(ValueError):
                merge_terms(self.directory, ids)
        self.assertEqual(set(self.files), {p.name for p in self.directory.iterdir()})

    def test_audio_approval_from_open_tab_keeps_imports_across_multiple_saves(self):
        path = self.directory / "terms.csv"
        before = "id;lang;term_text;has_audio\n1;fr;lire;false\n2;de;lesen;false\n"
        path.write_text(before)
        tables = EditorTables(self.directory, self.directory)
        extra = "3;fr;trois;false\n"
        path.write_text(before + extra)
        (self.directory / "term_fr1.mp3").write_bytes(b"fixture")
        approved = before.replace("lire;false", "lire;true")
        tables.save(path.name, approved)
        self.assertEqual(path.read_text(), approved + extra)
        revised = approved.replace("lesen", "vorlesen")
        tables.save(path.name, revised)
        self.assertEqual(path.read_text(), revised + extra)
        tables.save(path.name, revised + extra)
        self.assertEqual(path.read_text(), revised + extra)

    def test_parallel_translation_changes_keep_additions_and_explicit_removals(self):
        tables = EditorTables(self.directory, self.directory)
        path = self.directory / "term_links.csv"
        path.write_text(self.files[path.name] + "4;5;\n")
        tables.save(path.name, self.files[path.name].replace("2;3;\n", "") + "6;7;\n")
        self.assertEqual(path.read_text(), "fr_id;de_id;priority\n1;3;1\n4;5;\n6;7;\n")

    def test_first_edit_after_reload_can_change_an_imported_row(self):
        path = self.directory / "sentences.csv"
        tables = EditorTables(self.directory, self.directory)
        imported = self.files[path.name] + "3;Salut !;Hallo!\n"
        path.write_text(imported)
        updated = imported.replace("Hallo!", "Hi!")
        tables.save(path.name, updated, baseline=imported)
        self.assertIn("3;Salut !;Hi!", path.read_text())

    def test_parallel_edit_of_same_row_never_overwrites_disk(self):
        tables = EditorTables(self.directory, self.directory)
        path = self.directory / "sentences.csv"
        external = self.files[path.name].replace("viens", "pars")
        path.write_text(external)
        with self.assertRaisesRegex(ValueError, "Parallel"):
            tables.save(path.name, self.files[path.name].replace("viens", "cours"))
        self.assertEqual(path.read_text(), external)

    def test_index_includes_unapproved_audio_and_saving_preserves_it(self):
        names = {"term_de4.mp3", "fr1.mp3", "de1.mp3"}
        for name in names | {"other.mp3", "term_de4.wav"}:
            (self.directory / name).write_bytes(b"fixture")
        self.assertEqual(recording_names(self.directory), names)
        for status in ("false", "true"):
            csv = f"id;lang;has_audio\n4;de;{status}\n"
            self.assertEqual(reconcile_audio("terms.csv", csv, self.directory), csv)
            self.assertEqual((self.directory / "term_de4.mp3").read_bytes(), b"fixture")

    def test_missing_and_stale_recordings_are_disabled(self):
        from unittest.mock import patch
        fresh = Path('term_fr1.mp3')
        stale = Path('term_fr2.mp3')
        with patch.object(Path, 'glob', return_value=[fresh, stale]), patch.object(Path, 'is_file', return_value=True):
            terms = 'id;lang;has_audio\n1;fr;true\n2;fr;false\n3;de;true\n'
            result = reconcile_audio('terms.csv', terms, self.directory)
            self.assertEqual(result, terms.replace('3;de;true', '3;de;false'))
        sentences = reconcile_audio('sentences.csv', self.files['sentences.csv'], self.directory)
        self.assertIn('has_audio_fr;has_audio_de', sentences)
        self.assertTrue(sentences.endswith(';false;false\n'))
