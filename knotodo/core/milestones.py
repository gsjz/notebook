from uuid import uuid4

from core.storage import load_state, mutate_state


def list_milestones() -> list[dict]:
    return load_state()["milestones"]


def create_milestone(payload: dict) -> dict:
    item = {**payload, "id": str(uuid4())}

    def add(state: dict) -> tuple[dict, bool]:
        state["milestones"].append(item)
        return item, True

    created, _ = mutate_state(add)
    return created


def update_milestone(milestone_id: str, payload: dict) -> dict | None:
    def update(state: dict) -> tuple[dict | None, bool]:
        for item in state["milestones"]:
            if item["id"] == milestone_id:
                item.update(payload)
                return item, True
        return None, False

    updated, _ = mutate_state(update)
    return updated


def delete_milestone(milestone_id: str) -> bool:
    def remove(state: dict) -> tuple[bool, bool]:
        for index, item in enumerate(state["milestones"]):
            if item["id"] == milestone_id:
                state["milestones"].pop(index)
                return True, True
        return False, False

    deleted, _ = mutate_state(remove)
    return deleted
