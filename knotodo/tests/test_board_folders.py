import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from pydantic import ValidationError

from api.routes import add_board, board_view, boards, patch_board
from api.schemas import BoardPatchPayload, BoardPayload
from core import storage


class BoardFolderTests(unittest.TestCase):
    def setUp(self):
        directory = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.db = directory / "state.json"
        self.enterContext(patch.multiple(
            storage, DB_FILE=str(self.db), BACKUP_FILE=str(directory / "backup.json"),
            LOCK_FILE=str(directory / "state.lock"),
        ))

    def test_nested_board_metadata_survives_edits_and_moves(self):
        board = add_board(BoardPayload(
            title="First week", folder=" Plans / Year / Term ", week_start="2030-01-07",
            plan_url="/plans/week/", print_url="/workbook/?book=practice#page=1",
        ))["item"]
        self.assertEqual(board["folder"], "Plans/Year/Term")
        self.assertEqual(board["week_start"], "2030-01-07")
        self.assertEqual(board["plan_url"], "/plans/week/")
        self.assertEqual(board["print_url"], "/workbook/?book=practice#page=1")
        key = board["id"]
        patch_board(key, BoardPatchPayload(title="Renamed", description="Notes"))
        moved = patch_board(key, BoardPatchPayload(folder="Other"))["item"]
        self.assertEqual(moved, {
            **board, "title": "Renamed", "description": "Notes",
            "folder": "Other", "updated_at": moved["updated_at"],
        })
        self.assertIn(moved, boards()["items"])
        self.assertEqual(board_view(key)["board"], moved)
        patch_board(key, BoardPatchPayload(folder="", plan_url="", print_url="", week_start=""))
        cleared = board_view(key)["board"]
        for field in ("folder", "plan_url", "print_url", "week_start"):
            self.assertEqual(cleared[field], "")

    def test_legacy_data_and_invalid_optional_fields_preserve_the_board(self):
        state = storage.load_state()
        original = state["boards"][0].copy()
        for key in ("folder", "week_start", "plan_url", "print_url"):
            del state["boards"][0][key]
        self.db.write_text(json.dumps(state))
        self.assertEqual(storage.load_state(), {**state, "boards": [original]})
        state["boards"][0].update(folder="Group", week_start="bad", plan_url="//invalid", print_url=123)
        self.db.write_text(json.dumps(state))
        self.assertEqual(storage.load_state(), {**state, "boards": [{**original, "folder": "Group"}]})

    def test_reject_invalid_paths_and_dates(self):
        invalid = {
            "folder": ("/foo", "foo/", "foo/ /bar", "foo/.", "../bar", "foo\\bar"),
            "week_start": ("2030-02-29", "20300107", "2030-W01-1"),
            "plan_url": ("relative", "//example.org", "https://example.org/", "/\\example.org"),
            "print_url": ("javascript:0", "/\n/example.org", "/test\x00", "/test\t"),
        }
        for field, values in invalid.items():
            for value in values:
                for model in (BoardPayload, BoardPatchPayload):
                    with self.subTest(model=model, field=field, value=value), self.assertRaises(ValidationError):
                        model(title="Board", **{field: value})
