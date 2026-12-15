from datetime import date
from typing import Annotated

from pydantic import AfterValidator, BaseModel, Field, StringConstraints

from core.storage import board_folder, board_local_url, board_week_start


def _calendar_date(value: str) -> str:
    if date.fromisoformat(value).isoformat() != value:
        raise ValueError("日期格式应为 YYYY-MM-DD。")
    return value


MilestoneTitle = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
MilestoneDate = Annotated[str, AfterValidator(_calendar_date)]


class MilestonePayload(BaseModel):
    title: MilestoneTitle
    date: MilestoneDate
    estimated: bool = False


class MilestonePatchPayload(BaseModel):
    title: MilestoneTitle | None = None
    date: MilestoneDate | None = None
    estimated: bool | None = None


class TodoPayload(BaseModel):
    title: str = Field(min_length=1, max_length=120)
    date: str
    due_time: str = ""
    source_template_id: str = ""
    preferred_block_minutes: int = 45
    preferred_block_color: str = "slate"
    priority: str = "medium"
    notes: str = ""
    completed: bool = False


class TodoPatchPayload(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=120)
    date: str | None = None
    due_time: str | None = None
    source_template_id: str | None = None
    preferred_block_minutes: int | None = None
    preferred_block_color: str | None = None
    priority: str | None = None
    notes: str | None = None
    completed: bool | None = None


class EventPayload(BaseModel):
    title: str = Field(min_length=1, max_length=120)
    date: str = ""
    start_time: str = ""
    end_time: str = ""
    color: str = "teal"
    notes: str = ""
    source_todo_id: str = ""
    event_type: str = "interval"
    repeat_rule: str = "none"
    repeat_weekdays: list[str] = Field(default_factory=list)


class EventPatchPayload(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=120)
    date: str | None = None
    start_time: str | None = None
    end_time: str | None = None
    color: str | None = None
    notes: str | None = None
    source_todo_id: str | None = None
    event_type: str | None = None
    repeat_rule: str | None = None
    repeat_weekdays: list[str] | None = None


class TemplatePayload(BaseModel):
    title: str = Field(min_length=1, max_length=120)
    due_time: str = ""
    priority: str = "medium"
    notes: str = ""
    weekdays: list[str] = Field(default_factory=list)
    default_block_minutes: int = 45
    default_block_color: str = "slate"


class TemplatePatchPayload(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=120)
    due_time: str | None = None
    priority: str | None = None
    notes: str | None = None
    weekdays: list[str] | None = None
    default_block_minutes: int | None = None
    default_block_color: str | None = None


BoardFolder = Annotated[str, AfterValidator(board_folder)]
BoardWeekStart = Annotated[str, AfterValidator(board_week_start)]
BoardLocalUrl = Annotated[str, AfterValidator(board_local_url)]


class BoardPayload(BaseModel):
    title: str = Field(min_length=1, max_length=120)
    description: str = ""
    color: str = "slate"
    folder: BoardFolder = ""
    week_start: BoardWeekStart = ""
    plan_url: BoardLocalUrl = ""
    print_url: BoardLocalUrl = ""


class BoardPatchPayload(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=120)
    description: str | None = None
    color: str | None = None
    folder: BoardFolder | None = None
    week_start: BoardWeekStart | None = None
    plan_url: BoardLocalUrl | None = None
    print_url: BoardLocalUrl | None = None


class LanePayload(BaseModel):
    board_id: str = Field(min_length=1)
    title: str = Field(min_length=1, max_length=80)
    position: int | None = None


class LanePatchPayload(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=80)
    position: int | None = None


class LaneMovePayload(BaseModel):
    position: int


class LaneArchivePayload(BaseModel):
    archived: bool = True


class CardChecklistItemPayload(BaseModel):
    id: str = ""
    text: str = Field(min_length=1, max_length=120)
    done: bool = False


class CardCompletionPayload(BaseModel, extra="forbid"):
    done: bool = Field(strict=True)
    item_id: str | None = Field(default=None, min_length=1)


class CardPayload(BaseModel):
    board_id: str = Field(min_length=1)
    lane_id: str = Field(min_length=1)
    title: str = Field(min_length=1, max_length=160)
    description: str = ""
    labels: list[str] = Field(default_factory=list)
    members: list[str] = Field(default_factory=list)
    checklist: list[CardChecklistItemPayload] = Field(default_factory=list)
    due_date: str = ""
    color: str = "slate"
    event_type: str = "none"
    date: str = ""
    repeat_end_date: str = ""
    start_time: str = ""
    end_time: str = ""
    repeat_rule: str = "none"
    repeat_weekdays: list[str] = Field(default_factory=list)
    archived: bool = False
    position: int | None = None


class CardPatchPayload(BaseModel):
    board_id: str | None = None
    lane_id: str | None = None
    title: str | None = Field(default=None, min_length=1, max_length=160)
    description: str | None = None
    labels: list[str] | None = None
    members: list[str] | None = None
    checklist: list[CardChecklistItemPayload] | None = None
    due_date: str | None = None
    color: str | None = None
    event_type: str | None = None
    date: str | None = None
    repeat_end_date: str | None = None
    start_time: str | None = None
    end_time: str | None = None
    repeat_rule: str | None = None
    repeat_weekdays: list[str] | None = None
    archived: bool | None = None
    position: int | None = None


class CardMovePayload(BaseModel):
    lane_id: str = Field(min_length=1)
    position: int | None = None
    before_card_id: str | None = None
    after_card_id: str | None = None
