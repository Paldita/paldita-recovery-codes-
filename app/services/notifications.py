from typing import Dict, Any

class AlertService:
    def __init__(self):
        self.alerts = []

    def create_alert(self, title: str, message: str, urgency: str = "normal") -> Dict[str, Any]:
        alert = {"title": title, "message": message, "urgency": urgency}
        self.alerts.append(alert)
        return alert

    def get_alerts(self):
        return self.alerts
