import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi import HTTPException
from pydantic import ValidationError

from api.routes import add_milestone, milestones, patch_milestone, remove_milestone
from api.schemas import MilestonePatchPayload, MilestonePayload
from core import storage


class MilestoneTests(unittest.TestCase):
    def setUp(self):
        directory = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.db = directory / "state.json"
        self.enterContext(patch.multiple(
            storage, DB_FILE=str(self.db), BACKUP_FILE=str(directory / "backup.json"),
            LOCK_FILE=str(directory / "state.lock"),
        ))

    def test_existing_board_gets_defaults_only_once(self):
        initial = storage.load_state()
        defaults = initial.pop("milestones")
        self.assertTrue(defaults)
        self.assertTrue(all(item["estimated"] for item in defaults))
        self.db.write_text(json.dumps(initial), encoding="utf-8")
        self.assertEqual(milestones()["items"], defaults)
        for item in defaults:
            remove_milestone(item["id"])
        self.assertEqual(storage.load_state(), {**initial, "milestones": []})
        self.assertEqual(json.loads(Path(storage.BACKUP_FILE).read_text())["milestones"], [])

    def test_update_resorts_and_preserves_unmodified_fields(self):
        item = add_milestone(MilestonePayload(title="  模考  ", date="2028-02-29", estimated=True))["item"]
        self.assertEqual(item["title"], "模考")
        updated = patch_milestone(item["id"], MilestonePatchPayload(date="2026-12-12", estimated=False))["item"]
        self.assertEqual(updated, {**item, "date": "2026-12-12", "estimated": False})
        self.assertEqual(milestones()["items"][0], updated)
        remove_milestone(item["id"])
        with self.assertRaises(HTTPException) as error:
            patch_milestone(item["id"], MilestonePatchPayload(title="新名称"))
        self.assertEqual(error.exception.status_code, 404)

    def test_invalid_titles_and_dates(self):
        for payload in ({"title": "  "}, {"title": "题" * 81}, {"date": "2027-02-29"}, {"date": "20271211"}):
            with self.subTest(payload=payload), self.assertRaises(ValidationError):
                MilestonePatchPayload(**payload)
