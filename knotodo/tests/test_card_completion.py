import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from unittest.mock import ANY, patch

from fastapi import HTTPException
from pydantic import ValidationError

from api.routes import add_card, board_view, patch_card, patch_card_completion, post_move_card
from api.schemas import CardCompletionPayload, CardMovePayload, CardPatchPayload, CardPayload
from core import storage


class CardCompletionTests(unittest.TestCase):
    def setUp(self):
        directory = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.enterContext(patch.multiple(
            storage, DB_FILE=str(directory / "state.json"), BACKUP_FILE=str(directory / "backup.json"),
            LOCK_FILE=str(directory / "state.lock"),
        ))
        state = storage.load_state()
        self.board = state["boards"][0]["id"]
        self.lane = state["lanes"][0]["id"]

    def create(self, title, **kwargs):
        return add_card(CardPayload(board_id=self.board, lane_id=self.lane, title=title, **kwargs))["item"]

    def complete(self, card_id, done, item_id=None):
        return patch_card_completion(card_id, CardCompletionPayload(done=done, item_id=item_id))["item"]

    def test_atomic_item_and_whole_card_completion_preserve_order_and_notes(self):
        first = self.create(
            "数学", event_type="interval", date="2026-12-14", start_time="08:30", end_time="09:25",
            checklist=[{"text": "计算"}, {"text": "验证"}],
        )
        self.create("英语")
        first_id = first["id"]
        patch_card(first_id, CardPatchPayload(description="最新备注"))
        one, two = [item["id"] for item in first["checklist"]]
        partial = self.complete(first_id, True, one)
        self.assertEqual([item["done"] for item in partial["checklist"]], [True, False])
        self.assertFalse(partial["completed"])
        self.assertEqual(partial["checklist_done"], 1)
        self.assertEqual(self.complete(first_id, True, one), partial)
        full = self.complete(first_id, True)
        self.assertTrue(full["completed"])
        self.assertEqual(full["description"], "最新备注")
        self.assertEqual(full["position"], first["position"])
        view = board_view(self.board, "2026-12-14")
        self.assertEqual(view["lanes"][0]["cards"][0], full)
        self.assertTrue(view["timeline_events"][0]["completed"])
        self.assertEqual(view["board"]["checklist_done"], 2)
        self.assertEqual(self.complete(first_id, False, two), partial | {"updated_at": ANY})
        self.assertEqual(self.complete(first_id, False)["checklist_done"], 0)
        post_move_card(first_id, CardMovePayload(lane_id=self.lane, position=1))
        self.assertEqual(board_view(self.board)["lanes"][0]["cards"][1]["id"], first_id)

    def test_card_without_checklist_survives_reload_and_edits(self):
        card = self.create("阅读")
        card_id = card["id"]
        self.assertFalse(card["completed"])
        checked = self.complete(card_id, True)
        self.assertTrue(checked["completed"])
        self.assertEqual(checked["checklist"], [])
        self.assertEqual(checked["checklist_total"], 0)
        self.assertEqual(board_view(self.board)["lanes"][0]["cards"][0], checked)
        self.assertTrue(patch_card(card_id, CardPatchPayload(title="精读", checklist=[]))["item"]["completed"])
        self.assertFalse(self.complete(card_id, False)["completed"])
        self.complete(card_id, True)
        added = patch_card(card_id, CardPatchPayload(checklist=[{"text": "新题"}]))["item"]
        self.assertFalse(added["completed"])
        self.complete(card_id, True)
        removed = patch_card(card_id, CardPatchPayload(checklist=[]))["item"]
        self.assertFalse(removed["completed"])

    def test_simultaneous_checks_do_not_overwrite_other_items(self):
        card = self.create("复习", checklist=[{"text": "上午"}, {"text": "下午"}])
        with ThreadPoolExecutor(max_workers=2) as pool:
            jobs = [pool.submit(self.complete, card["id"], True, item["id"]) for item in card["checklist"]]
            self.assertEqual(sorted(job.result()["checklist_done"] for job in jobs), [1, 2])
        self.assertTrue(board_view(self.board)["lanes"][0]["cards"][0]["completed"])

    def test_wrong_target_cannot_mark_a_whole_card_done(self):
        card = self.create("任务", checklist=[{"text": "练习"}])
        before = storage.load_state()
        for card_id, item_id in [(card["id"], "missing"), ("missing", None)]:
            with self.assertRaises(HTTPException) as error:
                self.complete(card_id, True, item_id)
            self.assertEqual(error.exception.status_code, 404)
        self.assertEqual(storage.load_state(), before)
        for payload in ({}, {"done": "false"}, {"done": True, "item_id": ""}, {"done": True, "itemId": "1"}):
            with self.subTest(payload=payload), self.assertRaises(ValidationError):
                CardCompletionPayload(**payload)
