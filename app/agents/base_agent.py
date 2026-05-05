from abc import ABC, abstractmethod
from typing import Any, Dict

class BaseAgent(ABC):
    name: str
    description: str

    def __init__(self) -> None:
        self.context = {}

    @abstractmethod
    def run(self, command: Dict[str, Any]) -> Dict[str, Any]:
        pass

    def summary(self, message: str) -> str:
        return f"{self.name} response: {message}"
