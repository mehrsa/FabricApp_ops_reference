import importlib.util
from pathlib import Path
import unittest

spec = importlib.util.spec_from_file_location("ingestion", Path(__file__).with_name("telemetry-ingestion.py"))
ingestion = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ingestion)


class TelemetryContractTests(unittest.TestCase):
    def test_normalizes_success_duration_and_deduplicates_by_source_id(self):
        row = {"timestamp": "2026-11-26T21:26:34.0555942Z", "itemId": "source", "operation": "askAssistant", "success": "False", "durationMs": "17.5"}
        value = ingestion.normalize_record(row, "requests", "app")
        self.assertEqual(value["outcome"], "failed")
        self.assertEqual(value["durationMs"], 17.5)
        self.assertEqual(value["id"], ingestion.normalize_record(row, "requests", "app")["id"])
        self.assertNotEqual(value["id"], ingestion.normalize_record(row, "requests", "other-app")["id"])

    def test_discards_sensitive_payloads_and_unknown_operation_names(self):
        row = {"timestamp": "2026-11-26T21:26:34Z", "itemId": "source", "operation": "customer supplied text", "message": "private payload", "customDimensions": {"token": "private"}, "durationMs": "NaN"}
        value = ingestion.normalize_record(row, "traces", "app")
        self.assertEqual(value["operation"], "traces")
        self.assertEqual(value["outcome"], "unknown")
        self.assertIsNone(value["durationMs"])
        self.assertNotIn("private", str(value))

    def test_rejects_rows_without_a_stable_source_identity(self):
        with self.assertRaises(ValueError):
            ingestion.normalize_record({"timestamp": "2026-11-26T21:26:34Z"}, "requests", "app")


if __name__ == "__main__":
    unittest.main()
