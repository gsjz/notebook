import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from pydantic import ValidationError

from api.routes import VocabularyPackRequest, vocabulary_pack
from core import review_vocabulary, vocabulary
from core.vocabulary_redirects import save_redirect


class VocabularyPackTests(unittest.TestCase):
    def setUp(self):
        root = self.enterContext(TemporaryDirectory())
        self.root = Path(root)
        for module in (review_vocabulary, vocabulary):
            self.enterContext(patch.object(module, "VOCAB_DIR", root))

    def pack(self, *words):
        req = VocabularyPackRequest(
            start="2024-12-30",
            entries=[{"category": "one", "word": word} for word in words],
        )
        return vocabulary_pack(req)["items"]

    def test_week_boundaries_and_missing_items_do_not_change_the_worksheet(self):
        records = {
            "first": [{"date": "2024-12-30", "score": 0}],
            "last": [{"date": "2025-01-05", "score": 2}, {"date": "2025-01-06", "score": 5}],
            "outside": [{"date": "2024-12-29", "score": 1}, {"date": "2025-01-06", "score": 4}],
            "invalid": [{"date": "2024-12-31"}, {"date": "2025-01-02", "score": "invalid"}],
        }
        for word, reviews in records.items():
            vocabulary.save_vocab(word, {"word": word, "reviews": reviews}, "one")
        before = {path: path.read_bytes() for path in self.root.rglob("*.json")}
        items = self.pack("outside", "first", "missing", "last", "invalid", "first")
        self.assertEqual([item and item["reviewed"] for item in items], [False, True, None, True, False, True])
        self.assertEqual(before, {path: path.read_bytes() for path in self.root.rglob("*.json")})

    def test_resolves_redirects_merges_and_phrase_keys(self):
        vocabulary.save_vocab("tackle", {"word": "tackle", "mergedFrom": ["tackled"]}, "one")
        vocabulary.save_vocab("deal with", {
            "word": "deal with",
            "reviews": [{"date": "2025-01-01", "score": 3}],
        }, "two")
        save_redirect(source_category="one", source_filename="deal-with.json",
                      target_category="two", target_filename="deal-with.json")
        self.assertEqual(self.pack("Deal With", "tackled"), [
            {"word": "deal with", "file": "deal-with.json", "category": "two", "reviewed": True},
            {"word": "tackle", "file": "tackle.json", "category": "one", "reviewed": False},
        ])

    def test_limits_pack_size_and_date(self):
        with self.assertRaises(ValidationError):
            self.pack(*(["word"] * 257))
        with self.assertRaises(ValidationError):
            VocabularyPackRequest(start="9999-12-31", entries=[])
