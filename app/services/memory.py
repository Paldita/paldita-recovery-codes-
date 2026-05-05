import json
from pathlib import Path
from threading import Lock
from typing import Any, Dict, Optional

class MemoryStore:
    def __init__(self, file_path: Path):
        self.file_path = file_path
        self.lock = Lock()
        self.data: Dict[str, Any] = {}

    def initialize(self) -> None:
        if self.file_path.exists():
            self.load()
        else:
            self.data = {}
            self.save()

    def load(self) -> None:
        with self.lock:
            with self.file_path.open("r", encoding="utf-8") as handle:
                self.data = json.load(handle)

    def save(self) -> None:
        self.file_path.parent.mkdir(parents=True, exist_ok=True)
        with self.lock:
            with self.file_path.open("w", encoding="utf-8") as handle:
                json.dump(self.data, handle, indent=2)

    def write(self, key: str, value: Any) -> None:
        keys = key.split(".")
        target = self.data
        for part in keys[:-1]:
            target = target.setdefault(part, {})
        target[keys[-1]] = value
        self.save()

    def read(self, key: str) -> Optional[Any]:
        target = self.data
        for part in key.split("."):
            if not isinstance(target, dict) or part not in target:
                return None
            target = target[part]
        return target
